import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';

export const maxDuration = 60;

interface SegmentInput {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  duration: number;
  maxWords: number;
  framesBase64?: string[];
}

interface PlannedSegmentOutput {
  segmentId: string;
  sceneSummary: string;
  onScreenText: string;
  deliveryTone: string;
  script: string;
  soundCue: string;
}

interface PlanScriptModelOutput {
  inferredContext: string;
  recommendedStyle: string;
  segments: PlannedSegmentOutput[];
}

type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; mime_type: string; data: string }
  | { type: 'video'; mime_type: string; data: string };

const MAX_INLINE_VIDEO_BYTES = 14 * 1024 * 1024;
const ALLOWED_PLANNER_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
]);

const GOAL_GUIDANCE: Record<string, string> = {
  commercial:
    'Write a crisp, high-converting product commercial with a compelling hook, clear benefits tied to what is on screen, and a clean closing call to action.',
  explainer:
    'Write a clear, welcoming product walkthrough explaining what new users are seeing on screen and how it solves their problem.',
  social:
    'Write a punchy, fast-paced short-form narration with tight hooks and natural conversational energy.',
  documentary:
    'Write a grounded, cinematic narrative voiceover that flows seamlessly from scene to scene.',
};

const PLAN_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    inferredContext: {
      type: 'string',
      description:
        'One-sentence summary of what the video is about based on visuals, on-screen text, and brief.',
    },
    recommendedStyle: {
      type: 'string',
      description:
        'Overall voice delivery style across the video (e.g. Confident, warm commercial narrator).',
    },
    segments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          segmentId: { type: 'string' },
          sceneSummary: { type: 'string' },
          onScreenText: {
            type: 'string',
            description:
              'Exact titles, labels, captions, or UI text visible on screen in this shot (empty string if none).',
          },
          deliveryTone: {
            type: 'string',
            description:
              'Specific vocal tone/pacing instruction for Gemini TTS on this shot (3 to 8 words).',
          },
          script: { type: 'string' },
          soundCue: { type: 'string' },
        },
        required: [
          'segmentId',
          'sceneSummary',
          'onScreenText',
          'deliveryTone',
          'script',
          'soundCue',
        ],
      },
    },
  },
  required: ['inferredContext', 'recommendedStyle', 'segments'],
};

function sanitizeSegments(raw: unknown): SegmentInput[] {
  if (!Array.isArray(raw)) return [];
  const result: SegmentInput[] = [];

  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim() : 'Clip';
    const startTime =
      typeof obj.startTime === 'number' && Number.isFinite(obj.startTime)
        ? obj.startTime
        : 0;
    const endTime =
      typeof obj.endTime === 'number' && Number.isFinite(obj.endTime)
        ? obj.endTime
        : startTime + 1;
    const duration = Math.max(0.5, endTime - startTime);
    const maxWords = Math.max(2, Math.floor(duration * 2.2));

    const framesBase64: string[] = [];
    if (Array.isArray(obj.framesBase64)) {
      for (const f of obj.framesBase64.slice(0, 3)) {
        if (typeof f === 'string' && f.length > 50) framesBase64.push(f);
      }
    } else if (typeof obj.frameBase64 === 'string' && obj.frameBase64.length > 50) {
      framesBase64.push(obj.frameBase64);
    }

    if (id) {
      result.push({
        id,
        title: title.slice(0, 60),
        startTime,
        endTime,
        duration,
        maxWords,
        framesBase64: framesBase64.length > 0 ? framesBase64 : undefined,
      });
    }
  }
  return result;
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return 'Unknown server error';
  }
}

function suggestFixForError(stage: string, message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('api_key') || lower.includes('api key')) {
    return 'Verify GEMINI_API_KEY is configured in the server environment.';
  }
  if (lower.includes('503') || lower.includes('high demand') || lower.includes('timed out')) {
    return 'Gemini is temporarily busy. Retry with Gemini 3.5 Flash Lite or wait a few seconds.';
  }
  if (lower.includes('429') || lower.includes('quota') || lower.includes('rate')) {
    return 'API rate limit reached. Wait 15 to 30 seconds before retrying.';
  }
  if (lower.includes('corrupted') || lower.includes('unable to process') || lower.includes('mime')) {
    return 'The raw video format was rejected by Gemini. Retry using multi-frame keyframe mode.';
  }
  if (stage === 'parse-json') {
    return 'The model returned malformed JSON. Click Analyze Video & Draft Script to retry.';
  }
  return 'Check the browser console for full request logs and retry.';
}

function extractCleanJson(rawText: string): PlanScriptModelOutput {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as PlanScriptModelOutput;
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timerId = setTimeout(
      () => reject(new Error(`Model request timed out after ${Math.round(timeoutMs / 1000)}s.`)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

async function callPlannerModel(model: string, input: ContentBlock[]) {
  const isLite = model === 'gemini-3.5-flash-lite';
  return await ai.interactions.create({
    model,
    input,
    generation_config: {
      thinking_level: isLite ? 'minimal' : 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: PLAN_RESPONSE_SCHEMA,
    },
    store: false,
  });
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let stage = 'init';
  let requestedModel = 'gemini-3.5-flash-lite';
  let analysisMode: 'full-video' | 'multi-frame' | 'brief-only' = 'brief-only';

  try {
    if (!process.env.GEMINI_API_KEY) {
      stage = 'auth-check';
      console.error('[CutReel /api/voiceover/plan-script] Missing GEMINI_API_KEY');
      return NextResponse.json(
        {
          error: 'GEMINI_API_KEY is not configured on the server.',
          stage,
          modelAttempted: requestedModel,
          analysisMode,
          suggestion: 'Add GEMINI_API_KEY to your server secrets and restart.',
        },
        { status: 500 },
      );
    }

    stage = 'parse-request';
    const contentType = req.headers.get('content-type') || '';
    let projectName = 'Video Project';
    let brief = '';
    let goalKey = 'commercial';
    let segments: SegmentInput[] = [];
    let videoBlock: { mime_type: string; data: string } | null = null;
    let videoBytes = 0;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const rawMeta = form.get('metadata');
      const meta =
        typeof rawMeta === 'string'
          ? (JSON.parse(rawMeta) as Record<string, unknown>)
          : {};
      if (typeof meta.projectName === 'string' && meta.projectName.trim()) {
        projectName = meta.projectName.trim().slice(0, 120);
      }
      if (typeof meta.brief === 'string') brief = meta.brief.trim();
      if (typeof meta.goal === 'string' && meta.goal in GOAL_GUIDANCE) {
        goalKey = meta.goal;
      }
      if (typeof meta.model === 'string' && ALLOWED_PLANNER_MODELS.has(meta.model)) {
        requestedModel = meta.model;
      }
      segments = sanitizeSegments(meta.segments);

      const file = form.get('video');
      if (file instanceof File && file.size > 0) {
        videoBytes = file.size;
        if (file.size > MAX_INLINE_VIDEO_BYTES) {
          return NextResponse.json(
            {
              error: `Video file (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 14 MB direct-upload limit.`,
              stage,
              modelAttempted: requestedModel,
              analysisMode: 'full-video',
              suggestion: 'Retry using compact multi-frame keyframe mode.',
            },
            { status: 413 },
          );
        }
        const buf = Buffer.from(await file.arrayBuffer());
        videoBlock = {
          mime_type: file.type && file.type.startsWith('video/') ? file.type : 'video/mp4',
          data: buf.toString('base64'),
        };
      }
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      if (typeof body.projectName === 'string' && body.projectName.trim()) {
        projectName = body.projectName.trim().slice(0, 120);
      }
      if (typeof body.brief === 'string') brief = body.brief.trim();
      if (typeof body.goal === 'string' && body.goal in GOAL_GUIDANCE) {
        goalKey = body.goal;
      }
      if (typeof body.model === 'string' && ALLOWED_PLANNER_MODELS.has(body.model)) {
        requestedModel = body.model;
      }
      segments = sanitizeSegments(body.segments);
    }

    if (segments.length === 0) {
      return NextResponse.json(
        {
          error: 'Enable at least one timeline clip before drafting a script.',
          stage: 'validate-segments',
          modelAttempted: requestedModel,
          analysisMode,
          suggestion: 'Check at least one shot in the left Shots panel.',
        },
        { status: 400 },
      );
    }

    const totalFrames = segments.reduce(
      (sum, seg) => sum + (seg.framesBase64?.length ?? 0),
      0,
    );
    analysisMode = videoBlock
      ? 'full-video'
      : totalFrames > 0
        ? 'multi-frame'
        : 'brief-only';

    if (!brief && analysisMode === 'brief-only') {
      return NextResponse.json(
        {
          error:
            'No creative brief was entered and visual analysis is disabled.',
          stage: 'validate-input',
          modelAttempted: requestedModel,
          analysisMode,
          suggestion:
            'Either turn on "Watch video & read on-screen text" or enter a short Creative Brief.',
        },
        { status: 400 },
      );
    }

    console.info('[CutReel /api/voiceover/plan-script] Start', {
      projectName,
      requestedModel,
      analysisMode,
      segmentCount: segments.length,
      videoMB: videoBytes > 0 ? Number((videoBytes / (1024 * 1024)).toFixed(2)) : 0,
      frameCount: totalFrames,
      hasBrief: Boolean(brief),
    });

    stage = 'build-prompt';
    const instructionLines = [
      'You are an expert commercial video director, copywriter, and voiceover coach.',
      `Project title: "${projectName}".`,
      `Format goal: ${GOAL_GUIDANCE[goalKey]}`,
      brief
        ? `User creative brief: ${brief.slice(0, 1600)}`
        : 'No user brief was provided. Carefully read ALL on-screen text, titles, captions, UI callouts, and visuals across the video to infer the exact product, audience, message, and goal.',
      '',
      'CRITICAL RULES:',
      '1. Analyze the ENTIRE video and ALL visible on-screen text (OCR) in one continuous pass so every shot blends seamlessly into the next like a single cohesive voiceover. Never repeat introductions across shots.',
      '2. Read any on-screen text, titles, overlays, or UI labels within each shot time range and record them in onScreenText. Use that text to shape the script and vocal tone naturally.',
      '3. STRICT TIMING: Never exceed each shot maxWords budget (~2.2 words/sec) so the spoken voiceover finishes comfortably inside each shot.',
      '4. For EACH shot, write a tailored deliveryTone instruction (3 to 8 words) that guides Gemini TTS on pacing, warmth, and emphasis for that exact moment.',
      '5. Return clean spoken script text only (no quotes, stage directions, or timestamps) and an entry for EVERY segmentId below.',
    ];

    const contentBlocks: ContentBlock[] = [
      { type: 'text', text: instructionLines.join('\n') },
    ];

    if (videoBlock) {
      contentBlocks.push({
        type: 'video',
        mime_type: videoBlock.mime_type,
        data: videoBlock.data,
      });
      const timelineSpec = segments
        .map(
          (seg, idx) =>
            `Shot ${idx + 1} | segmentId: "${seg.id}" | title: "${seg.title}" | time: ${seg.startTime.toFixed(2)}s to ${seg.endTime.toFixed(2)}s | duration: ${seg.duration.toFixed(1)}s | strict maxWords: ${seg.maxWords}`,
        )
        .join('\n');
      contentBlocks.push({
        type: 'text',
        text: `Segment timeline map (align each line to its exact video timeframe):\n${timelineSpec}`,
      });
    } else {
      segments.forEach((seg, idx) => {
        contentBlocks.push({
          type: 'text',
          text: `Shot ${idx + 1} | segmentId: "${seg.id}" | title: "${seg.title}" | time: ${seg.startTime.toFixed(2)}s to ${seg.endTime.toFixed(2)}s | duration: ${seg.duration.toFixed(1)}s | strict maxWords: ${seg.maxWords}`,
        });
        seg.framesBase64?.forEach((frame) => {
          contentBlocks.push({
            type: 'image',
            mime_type: 'image/jpeg',
            data: frame,
          });
        });
      });
    }

    stage = 'call-gemini';
    let modelUsed = requestedModel;
    let fallbackNotice = '';
    let interaction;

    try {
      interaction = await runWithTimeout(
        callPlannerModel(requestedModel, contentBlocks),
        requestedModel === 'gemini-4-hydrogen' ? 16_000 : 28_000,
      );
    } catch (primaryErr) {
      const primaryMsg = formatErrorMessage(primaryErr);
      console.warn('[CutReel /api/voiceover/plan-script] Primary model failed', {
        requestedModel,
        elapsedMs: Date.now() - startedAt,
        error: primaryMsg,
      });

      if (requestedModel !== 'gemini-3.5-flash-lite') {
        modelUsed = 'gemini-3.5-flash-lite';
        fallbackNotice = `Gemini 4 Hydrogen failed (${primaryMsg.slice(0, 80)}), so CutReel automatically completed the draft with Gemini 3.5 Flash Lite.`;
        interaction = await runWithTimeout(
          callPlannerModel('gemini-3.5-flash-lite', contentBlocks),
          28_000,
        );
      } else {
        throw primaryErr;
      }
    }

    stage = 'parse-json';
    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      throw new Error('Gemini returned an empty response body.');
    }

    const parsed = extractCleanJson(rawText);
    const plannedList = Array.isArray(parsed.segments) ? parsed.segments : [];
    const fallbackStyle =
      typeof parsed.recommendedStyle === 'string' &&
      parsed.recommendedStyle.trim()
        ? parsed.recommendedStyle.trim()
        : 'Clear, natural commercial narrator';

    const cleaned = plannedList.map((item) => ({
      segmentId: String(item.segmentId ?? ''),
      sceneSummary: String(item.sceneSummary ?? '').trim(),
      onScreenText: String(item.onScreenText ?? '').trim(),
      deliveryTone: String(item.deliveryTone ?? '').trim() || fallbackStyle,
      script: String(item.script ?? '')
        .replace(/^["'“”]+|["'“”]+$/g, '')
        .trim(),
      soundCue: String(item.soundCue ?? '').trim(),
    }));

    const elapsedMs = Date.now() - startedAt;
    console.info('[CutReel /api/voiceover/plan-script] Success', {
      modelUsed,
      analysisMode,
      returnedSegments: cleaned.length,
      elapsedMs,
    });

    return NextResponse.json({
      modelUsed,
      analysisMode,
      elapsedMs,
      fallbackNotice: fallbackNotice || undefined,
      inferredContext: String(parsed.inferredContext ?? '').trim(),
      recommendedStyle: fallbackStyle,
      segments: cleaned,
    });
  } catch (err) {
    const message = formatErrorMessage(err);
    const elapsedMs = Date.now() - startedAt;
    console.error('[CutReel /api/voiceover/plan-script] Failed', {
      stage,
      requestedModel,
      analysisMode,
      elapsedMs,
      error: message,
    });
    return NextResponse.json(
      {
        error: message,
        stage,
        modelAttempted: requestedModel,
        analysisMode,
        elapsedMs,
        suggestion: suggestFixForError(stage, message),
      },
      { status: 500 },
    );
  }
}
