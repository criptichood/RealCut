import type {
  ScriptPlannerModel,
  TimelineSegment,
} from '../types/cutter.types';
import { hasNonLinearOrImageSegments } from '../utils/timeline-sequence';
import { extractSegmentKeyframes } from './keyframe-extractor';

export { extractSegmentKeyframes };

// Keep direct multipart video uploads under 4 MB so reverse proxies never drop/413 them.
// Larger videos automatically use high-clarity multi-frame keyframes (start/mid/end per shot).
export const MAX_FULL_VIDEO_UPLOAD_BYTES = 4 * 1024 * 1024;

export interface AiErrorFeedback {
  title: string;
  stage: string;
  message: string;
  suggestion: string;
  model?: string;
  httpStatus?: number;
}

export class AiDiagnosticError extends Error {
  readonly feedback: AiErrorFeedback;

  constructor(feedback: AiErrorFeedback) {
    super(feedback.message);
    this.name = 'AiDiagnosticError';
    this.feedback = feedback;
  }
}

export function toAiErrorFeedback(
  err: unknown,
  fallbackTitle: string,
  fallbackStage: string,
): AiErrorFeedback {
  if (err instanceof AiDiagnosticError) return err.feedback;
  const raw = err instanceof Error ? err.message : String(err || 'Unknown error');
  const isNetwork =
    raw.toLowerCase().includes('failed to fetch') ||
    raw.toLowerCase().includes('networkerror');
  return {
    title: fallbackTitle,
    stage: fallbackStage,
    message: isNetwork
      ? `Network request failed (${raw}). The server connection was reset or the payload was blocked by the proxy.`
      : raw,
    suggestion: isNetwork
      ? 'Retry using multi-frame keyframe mode, or check your browser Network tab for the failed request.'
      : 'Open the browser console (F12) for the full [CutReel AI] error log and try again.',
  };
}

interface ApiErrorPayload {
  error?: string;
  stage?: string;
  modelAttempted?: string;
  analysisMode?: string;
  suggestion?: string;
}

/**
 * Safely parses JSON from an API response and converts HTML gateway errors
 * (e.g. 413 / 502 / 504) or structured server errors into AiDiagnosticError.
 */
export async function safeParseJsonResponse<T>(
  res: Response,
  context: { title: string; stage: string; model?: string },
): Promise<T & ApiErrorPayload> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new AiDiagnosticError({
      title: context.title,
      stage: context.stage,
      httpStatus: res.status,
      model: context.model,
      message: `Server returned an empty response (HTTP ${res.status}).`,
      suggestion: 'Check server logs and retry in a few seconds.',
    });
  }

  if (trimmed.startsWith('<')) {
    const isTimeout = res.status === 504 || res.status === 408;
    const isTooLarge = res.status === 413;
    throw new AiDiagnosticError({
      title: context.title,
      stage: context.stage,
      httpStatus: res.status,
      model: context.model,
      message: isTimeout
        ? `Gateway timed out (HTTP ${res.status}) while waiting for Gemini.`
        : isTooLarge
          ? `Upload rejected as too large (HTTP 413) by the gateway.`
          : `Server proxy returned an HTML error page (HTTP ${res.status}) instead of JSON.`,
      suggestion: isTooLarge
        ? 'Multi-frame keyframe mode keeps uploads under 500 KB and avoids 413 errors.'
        : 'Try Gemini 3.5 Flash Lite (faster) or retry in a few seconds.',
    });
  }

  let parsed: T & ApiErrorPayload;
  try {
    parsed = JSON.parse(trimmed) as T & ApiErrorPayload;
  } catch {
    throw new AiDiagnosticError({
      title: context.title,
      stage: 'parse-response',
      httpStatus: res.status,
      model: context.model,
      message: `Invalid JSON returned from server (HTTP ${res.status}): ${trimmed.slice(0, 140)}`,
      suggestion: 'Check browser console logs and try again.',
    });
  }

  if (!res.ok) {
    throw new AiDiagnosticError({
      title: context.title,
      stage: parsed.stage || context.stage,
      httpStatus: res.status,
      model: parsed.modelAttempted || context.model,
      message: parsed.error || `Request failed with HTTP ${res.status}.`,
      suggestion:
        parsed.suggestion ||
        'Inspect the browser console [CutReel AI] log for details and retry.',
    });
  }

  return parsed;
}

export interface PlannedSegmentLine {
  segmentId: string;
  sceneSummary: string;
  onScreenText: string;
  deliveryTone: string;
  script: string;
  soundCue: string;
}

export interface PlannedNarrationResult {
  modelUsed: string;
  analysisMode: 'full-video' | 'multi-frame' | 'brief-only';
  elapsedMs?: number;
  fallbackNotice?: string;
  inferredContext: string;
  recommendedStyle: string;
  segments: PlannedSegmentLine[];
}

export interface PlannedNarrationSummary {
  modelUsed: string;
  analysisMode: 'full-video' | 'multi-frame' | 'brief-only';
  elapsedMs?: number;
  fallbackNotice?: string;
  inferredContext: string;
  recommendedStyle: string;
  segmentCount: number;
}

export async function requestPlannedNarration(params: {
  projectName: string;
  sourceBlob: Blob;
  segments: TimelineSegment[];
  brief: string;
  goal: string;
  model: ScriptPlannerModel;
  includeFrames: boolean;
  forceMultiFrame?: boolean;
  onStatus?: (message: string) => void;
  onTrace?: (entry: string) => void;
}): Promise<PlannedNarrationResult> {
  const {
    projectName,
    sourceBlob,
    segments,
    brief,
    goal,
    model,
    includeFrames,
    forceMultiFrame = false,
    onStatus,
    onTrace,
  } = params;

  const modelLabel =
    model === 'gemini-4-hydrogen'
      ? 'Gemini 4 Hydrogen'
      : 'Gemini 3.5 Flash Lite';
  const videoMB = Number((sourceBlob.size / (1024 * 1024)).toFixed(2));
  const hasCustomSequence = hasNonLinearOrImageSegments(segments);
  const tryDirectFullVideo =
    includeFrames &&
    !forceMultiFrame &&
    !hasCustomSequence &&
    sourceBlob.size > 0 &&
    sourceBlob.size <= MAX_FULL_VIDEO_UPLOAD_BYTES;

  const emitStep = (msg: string) => {
    onStatus?.(msg);
    onTrace?.(msg);
    console.info(`[CutReel AI Script] ${msg}`);
  };

  console.info('[CutReel AI Script] Starting draft request', {
    projectName,
    model,
    goal,
    segmentCount: segments.length,
    videoMB,
    includeFrames,
    willTryFullVideo: tryDirectFullVideo,
  });

  let fallbackNote = '';

  const runMultiFrameOrBrief = async (): Promise<PlannedNarrationResult> => {
    let framesBySegment: Record<string, string[]> = {};
    if (includeFrames) {
      emitStep(`Sampling crisp keyframes across ${segments.length} shots...`);
      const extracted = await extractSegmentKeyframes(sourceBlob, segments);
      framesBySegment = extracted.frames;
      emitStep(
        `Sending ${extracted.totalFrames} keyframes (~${extracted.approxKB} KB) to ${modelLabel}...`,
      );
    } else {
      emitStep(`Sending creative brief (${segments.length} shots) to ${modelLabel}...`);
    }

    const res = await fetch('/api/voiceover/plan-script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName,
        brief,
        goal,
        model,
        segments: segments.map((seg) => ({
          id: seg.id,
          title: seg.title,
          startTime: seg.startTime,
          endTime: seg.endTime,
          framesBase64: framesBySegment[seg.id],
        })),
      }),
    });

    const data = await safeParseJsonResponse<Partial<PlannedNarrationResult>>(
      res,
      { title: 'Script Drafting Failed', stage: 'call-gemini', model },
    );

    if (!Array.isArray(data.segments) || data.segments.length === 0) {
      throw new AiDiagnosticError({
        title: 'Script Drafting Failed',
        stage: 'parse-response',
        model: data.modelUsed || model,
        message: 'Gemini returned 0 shot scripts.',
        suggestion: 'Click Analyze Video & Draft Script to retry.',
      });
    }

    return {
      modelUsed: data.modelUsed || model,
      analysisMode: data.analysisMode || (includeFrames ? 'multi-frame' : 'brief-only'),
      elapsedMs: data.elapsedMs,
      fallbackNotice: [fallbackNote, data.fallbackNotice].filter(Boolean).join(' ') || undefined,
      inferredContext: data.inferredContext || '',
      recommendedStyle: data.recommendedStyle || 'Clear, natural commercial narrator',
      segments: data.segments,
    };
  };

  if (tryDirectFullVideo) {
    try {
      emitStep(`Uploading full video (${videoMB} MB) to ${modelLabel}...`);
      const form = new FormData();
      const ext = sourceBlob.type.includes('webm') ? 'webm' : 'mp4';
      form.append('video', sourceBlob, `video.${ext}`);
      form.append(
        'metadata',
        JSON.stringify({
          projectName,
          brief,
          goal,
          model,
          segments: segments.map((seg) => ({
            id: seg.id,
            title: seg.title,
            startTime: seg.startTime,
            endTime: seg.endTime,
          })),
        }),
      );

      const res = await fetch('/api/voiceover/plan-script', {
        method: 'POST',
        body: form,
      });

      const data = await safeParseJsonResponse<Partial<PlannedNarrationResult>>(
        res,
        { title: 'Script Drafting Failed', stage: 'upload-video', model },
      );

      if (!Array.isArray(data.segments) || data.segments.length === 0) {
        throw new Error('Gemini returned 0 shot scripts.');
      }

      console.info('[CutReel AI Script] Full-video draft succeeded', {
        modelUsed: data.modelUsed,
        elapsedMs: data.elapsedMs,
        segments: data.segments.length,
      });

      return {
        modelUsed: data.modelUsed || model,
        analysisMode: data.analysisMode || 'full-video',
        elapsedMs: data.elapsedMs,
        fallbackNotice: data.fallbackNotice,
        inferredContext: data.inferredContext || '',
        recommendedStyle: data.recommendedStyle || 'Clear, natural commercial narrator',
        segments: data.segments,
      };
    } catch (directErr) {
      const fb = toAiErrorFeedback(directErr, 'Full-video upload failed', 'upload-video');
      console.warn('[CutReel AI Script] Full-video upload failed, auto-retrying with multi-frame keyframes', fb);
      fallbackNote = `Direct video upload failed (${fb.message}), so CutReel automatically switched to multi-frame keyframe mode.`;
      emitStep('Direct upload blocked; switching automatically to multi-frame keyframes...');
      return await runMultiFrameOrBrief();
    }
  }

  const result = await runMultiFrameOrBrief();
  console.info('[CutReel AI Script] Draft succeeded', {
    modelUsed: result.modelUsed,
    analysisMode: result.analysisMode,
    elapsedMs: result.elapsedMs,
    segments: result.segments.length,
  });
  return result;
}

export async function requestFitScript(params: {
  script: string;
  targetDurationSeconds: number;
  style: string;
  contextBefore: string;
  contextAfter: string;
}): Promise<string> {
  console.info('[CutReel AI FitScript] Tightening script', {
    targetDurationSeconds: params.targetDurationSeconds,
    chars: params.script.length,
  });
  const res = await fetch('/api/voiceover/fit-script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await safeParseJsonResponse<{ fittedScript?: string }>(res, {
    title: 'Script Fitting Failed',
    stage: 'fit-script',
    model: 'gemini-3.5-flash-lite',
  });
  if (!data.fittedScript) {
    throw new AiDiagnosticError({
      title: 'Script Fitting Failed',
      stage: 'fit-script',
      message: 'AI returned an empty shortened script.',
      suggestion: 'Try again or trim a few words manually.',
    });
  }
  return data.fittedScript;
}

export async function requestVoiceoverTts(params: {
  text: string;
  voice: string;
  model: string;
  style: string;
  clipPosition: 'solo' | 'opening' | 'middle' | 'closing';
  targetDurationSeconds: number;
}): Promise<{ audioBase64: string; mimeType: string; elapsedMs?: number }> {
  console.info('[CutReel AI TTS] Generating clip audio', {
    model: params.model,
    voice: params.voice,
    chars: params.text.length,
    clipPosition: params.clipPosition,
  });
  const res = await fetch('/api/voiceover/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await safeParseJsonResponse<{
    audioBase64?: string;
    mimeType?: string;
    elapsedMs?: number;
  }>(res, {
    title: 'Voiceover Audio Failed',
    stage: 'call-gemini-tts',
    model: params.model,
  });
  if (!data.audioBase64) {
    throw new AiDiagnosticError({
      title: 'Voiceover Audio Failed',
      stage: 'call-gemini-tts',
      model: params.model,
      message: 'Gemini TTS returned no audio data.',
      suggestion: 'Retry or switch between Flash Lite TTS and Flash TTS.',
    });
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
    elapsedMs: data.elapsedMs,
  };
}
