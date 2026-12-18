import type {
  MusicGeneratorModel,
  TimelineSegment,
} from '../types/cutter.types';
import { AiDiagnosticError } from './segment-frames';

export type MusicEnergy = 'calm' | 'mid' | 'upbeat';

export interface MusicStylePreset {
  id: string;
  label: string;
  energy: MusicEnergy;
  prompt: string;
}

export const LYRIA_STYLE_PRESETS: MusicStylePreset[] = [
  {
    id: 'commercial',
    label: 'Commercial Beat',
    energy: 'mid',
    prompt:
      'Modern polished commercial background beat with warm electric piano chords, subtle muted guitar plucks, soft punchy kick, and clean bassline',
  },
  {
    id: 'lofi',
    label: 'Lo-Fi Chill',
    energy: 'calm',
    prompt:
      'Warm instrumental lo-fi hip-hop beat with mellow jazz piano chords, soft dusty snare groove, and gentle sub bass',
  },
  {
    id: 'tech',
    label: 'Modern Tech',
    energy: 'mid',
    prompt:
      'Clean contemporary SaaS explainer underscore with crisp marimba synth arpeggios, soft electronic pulse, and uplifting ambient pads',
  },
  {
    id: 'cinematic',
    label: 'Cinematic Calm',
    energy: 'calm',
    prompt:
      'Atmospheric cinematic underscore with warm felt piano, subtle cello pad swells, and gentle ambient percussion',
  },
  {
    id: 'reel',
    label: 'Upbeat Reel',
    energy: 'upbeat',
    prompt:
      'Energetic modern social reel instrumental beat with bouncy synth bass, crisp hi-hat rhythm, and bright chord stabs',
  },
  {
    id: 'corporate',
    label: 'Clean Corporate',
    energy: 'mid',
    prompt:
      'Minimal inspiring acoustic guitar harmonics, soft muted claps, and warm ambient synth bed with wide space for narration',
  },
];

export const LYRIA_MODEL_OPTIONS: Array<{
  id: MusicGeneratorModel;
  name: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'lyria-4',
    name: 'Lyria 4',
    badge: 'Full + Editable',
    description: '45s to 5 min studio instrumental track with follow-up beat edits',
  },
  {
    id: 'lyria-3-clip-preview',
    name: 'Lyria 3 Clip',
    badge: 'Fast 30s',
    description: 'Quick 30-second instrumental loop for short reels and previews',
  },
];

export const MUSIC_ENERGY_OPTIONS: Array<{ id: MusicEnergy; label: string }> = [
  { id: 'calm', label: 'Calm' },
  { id: 'mid', label: 'Mid-Tempo' },
  { id: 'upbeat', label: 'Upbeat' },
];

export type MusicDurationChoice = 'match' | 45 | 90 | 120 | 180 | 300;

export const LYRIA4_DURATION_OPTIONS: Array<{
  id: MusicDurationChoice;
  label: string;
}> = [
  { id: 'match', label: 'Match Video' },
  { id: 45, label: '45s' },
  { id: 90, label: '1m 30s' },
  { id: 120, label: '2m' },
  { id: 180, label: '3m' },
  { id: 300, label: '5m' },
];

export function formatCompactDuration(seconds: number): string {
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
}

export function buildVideoMatchedMusicPrompt(
  projectName: string,
  segments: TimelineSegment[],
): string {
  const cues = segments
    .map((s) => s.soundCue?.trim())
    .filter((v): v is string => Boolean(v));
  const summaries = segments
    .map((s) => s.sceneSummary?.trim())
    .filter((v): v is string => Boolean(v))
    .slice(0, 3);

  if (cues.length > 0) {
    return `Clean instrumental commercial background beat inspired by ${cues.slice(0, 2).join(' and ')} for "${projectName}", warm modern production with clear headroom for voiceover`;
  }
  if (summaries.length > 0) {
    return `Modern instrumental background beat fitting a video showing ${summaries.join('; ')}, steady warm groove with plenty of clarity for narration`;
  }
  return `Clean modern instrumental background beat for "${projectName}", warm Rhodes chords, subtle crisp percussion, and smooth bassline with clear space for voiceover`;
}

export interface GeneratedMusicResult {
  blob: Blob;
  mimeType: string;
  model: string;
  interactionId?: string;
  elapsedMs: number;
}

export async function requestLyriaInstrumental(params: {
  prompt: string;
  model: MusicGeneratorModel;
  energy: MusicEnergy;
  durationSeconds: number;
  previousInteractionId?: string;
  isRefinement?: boolean;
  onStatus?: (message: string) => void;
  onTrace?: (step: string) => void;
}): Promise<GeneratedMusicResult> {
  const trace = (msg: string) => {
    console.info(`[CutReel AI Music] ${msg}`);
    params.onStatus?.(msg);
    params.onTrace?.(msg);
  };

  const label = params.model === 'lyria-4' ? 'Lyria 4' : 'Lyria 3 Clip';
  trace(
    params.isRefinement
      ? `Sending beat refinement to ${label}...`
      : `Requesting strictly instrumental track from ${label} (usually 15 to 45s)...`,
  );

  let response: Response;
  try {
    response = await fetch('/api/music/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: params.prompt,
        model: params.model,
        energy: params.energy,
        durationSeconds: params.durationSeconds,
        previousInteractionId: params.previousInteractionId,
        isRefinement: params.isRefinement,
      }),
    });
  } catch (networkErr) {
    const msg =
      networkErr instanceof Error ? networkErr.message : 'Network request failed.';
    console.error('[CutReel AI Music] Network error:', networkErr);
    throw new AiDiagnosticError({
      title: 'Music Request Network Error',
      stage: 'network-request',
      message: msg,
      model: params.model,
      suggestion:
        'Check your connection and retry. If generating a long track, try Lyria 3 Clip.',
    });
  }

  if (!response.ok) {
    const raw = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      // Non-JSON proxy error
    }
    const errMsg =
      typeof parsed.error === 'string'
        ? parsed.error
        : `Server returned HTTP ${response.status} while generating music.`;
    console.error('[CutReel AI Music] API error:', {
      status: response.status,
      parsed,
    });
    throw new AiDiagnosticError({
      title: 'AI Music Generation Failed',
      stage: typeof parsed.stage === 'string' ? parsed.stage : 'call-lyria',
      httpStatus: response.status,
      message: errMsg,
      model:
        typeof parsed.modelAttempted === 'string'
          ? parsed.modelAttempted
          : params.model,
      suggestion:
        typeof parsed.suggestion === 'string'
          ? parsed.suggestion
          : 'Confirm your paid API key is active in Settings > Secrets, then retry.',
    });
  }

  trace('Downloading synthesized instrumental audio...');
  const blob = await response.blob();
  const mimeType =
    response.headers.get('Content-Type') || blob.type || 'audio/mpeg';
  const model = response.headers.get('X-Music-Model') || params.model;
  const interactionId =
    response.headers.get('X-Music-Interaction-Id') || undefined;
  const elapsedHeader = Number(response.headers.get('X-Music-Elapsed-Ms'));
  const elapsedMs = Number.isFinite(elapsedHeader) ? elapsedHeader : 0;

  console.info('[CutReel AI Music] Complete:', {
    model,
    mimeType,
    bytes: blob.size,
    interactionId,
    elapsedMs,
  });

  return { blob, mimeType, model, interactionId, elapsedMs };
}
