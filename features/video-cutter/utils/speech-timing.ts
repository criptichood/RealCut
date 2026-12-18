import type { VoiceoverModel, VoiceoverVoice } from '../types/cutter.types';

export interface VoiceOption {
  id: VoiceoverVoice;
  label: string;
  character: string;
}

export interface TtsModelOption {
  id: VoiceoverModel;
  name: string;
  badge: string;
  description: string;
}

export const GEMINI_TTS_MODELS: TtsModelOption[] = [
  {
    id: 'gemini-3.8-flash-lite-tts',
    name: 'Gemini 3.8 Flash Lite TTS',
    badge: 'Fast',
    description: 'Low-latency narration & high-throughput voiceovers',
  },
  {
    id: 'gemini-3.8-flash-tts',
    name: 'Gemini 3.8 Flash TTS',
    badge: 'Expressive',
    description: 'Richer voice design, nuance & vocal cues (<breath>, <laugh>)',
  },
];

export const GEMINI_TTS_VOICES: VoiceOption[] = [
  { id: 'Kore', label: 'Kore', character: 'Clear, balanced narrator' },
  { id: 'Puck', label: 'Puck', character: 'Bright, upbeat host' },
  { id: 'Charon', label: 'Charon', character: 'Deep, grounded documentary' },
  { id: 'Fenrir', label: 'Fenrir', character: 'Bold, expressive storyteller' },
  { id: 'Zephyr', label: 'Zephyr', character: 'Warm, calm explainer' },
];

export const VOICEOVER_STYLE_PRESETS = [
  'Clear, natural video narrator',
  'Calm documentary storyteller',
  'Upbeat, energetic presenter',
  'Warm product explainer',
  'Crisp cinematic voiceover',
] as const;

export type TimingFitStatus = 'empty' | 'fits' | 'tight' | 'overflow';

export interface SpeechTimingEstimate {
  wordCount: number;
  estimatedSeconds: number;
  recommendedMaxWords: number;
  deltaSeconds: number;
  status: TimingFitStatus;
}

const WORDS_PER_SECOND = 2.45;

/**
 * Estimates spoken duration of a script, stripping expressive cues like <breath> or |mhm|.
 */
export function estimateSpeechDuration(
  script: string,
  clipDurationSeconds: number,
): SpeechTimingEstimate {
  const cleaned = script
    .replace(/<[^>]+>/g, ' ')
    .replace(/\|[^|]+\|/g, ' ')
    .trim();

  const recommendedMaxWords = Math.max(
    2,
    Math.floor(clipDurationSeconds * 2.25),
  );

  if (!cleaned) {
    return {
      wordCount: 0,
      estimatedSeconds: 0,
      recommendedMaxWords,
      deltaSeconds: -clipDurationSeconds,
      status: 'empty',
    };
  }

  const words = cleaned.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const sentenceBreaks = (cleaned.match(/[.!?]+/g) ?? []).length;
  const clauseBreaks = (cleaned.match(/[,;:\u2014\u2013]+/g) ?? []).length;

  const rawSeconds =
    wordCount / WORDS_PER_SECOND +
    Math.max(0, sentenceBreaks - 1) * 0.28 +
    clauseBreaks * 0.14;
  const estimatedSeconds = Math.round(rawSeconds * 10) / 10;
  const deltaSeconds =
    Math.round((estimatedSeconds - clipDurationSeconds) * 10) / 10;

  let status: TimingFitStatus = 'fits';
  if (estimatedSeconds > clipDurationSeconds + 0.15) {
    status = 'overflow';
  } else if (estimatedSeconds > clipDurationSeconds * 0.88) {
    status = 'tight';
  }

  return {
    wordCount,
    estimatedSeconds,
    recommendedMaxWords,
    deltaSeconds,
    status,
  };
}

export function base64ToAudioBlob(base64: string, mimeType = 'audio/wav'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function measureAudioBlobDuration(blob: Blob): Promise<number> {
  if (typeof AudioContext !== 'undefined') {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext();
      const buffer = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buffer.slice(0));
      return Math.round(decoded.duration * 100) / 100;
    } catch {
      // Fall back to HTMLAudioElement metadata below
    } finally {
      if (ctx && ctx.state !== 'closed') {
        await ctx.close().catch(() => undefined);
      }
    }
  }

  return new Promise<number>((resolve) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';
    const done = (val: number) => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0);
    };
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = url;
  });
}

export type ClipPosition = 'solo' | 'opening' | 'middle' | 'closing';

export function resolveClipPosition(index: number, total: number): ClipPosition {
  if (total <= 1) return 'solo';
  if (index === 0) return 'opening';
  if (index === total - 1) return 'closing';
  return 'middle';
}

export async function runConcurrentTaskPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<boolean>,
): Promise<void> {
  let nextIndex = 0;
  let halted = false;

  const runWorker = async () => {
    while (!halted) {
      const idx = nextIndex;
      nextIndex += 1;
      if (idx >= items.length) return;
      const ok = await worker(items[idx], idx);
      if (!ok) {
        halted = true;
        return;
      }
    }
  };

  const count = Math.min(Math.max(1, concurrency), items.length);
  await Promise.all(Array.from({ length: count }, () => runWorker()));
}

