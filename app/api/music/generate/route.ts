import { NextRequest, NextResponse } from 'next/server';
import { mediaBetaAi } from '@/lib/gemini';

export const maxDuration = 300;

const ALLOWED_MUSIC_MODELS = new Set(['lyria-4', 'lyria-3-clip-preview']);

interface MusicGenerateRequestBody {
  prompt?: unknown;
  model?: unknown;
  energy?: unknown;
  durationSeconds?: unknown;
  previousInteractionId?: unknown;
  isRefinement?: unknown;
}

function buildInstrumentalPrompt(params: {
  prompt: string;
  energy: string;
  durationSeconds: number | null;
  isRefinement: boolean;
}): string {
  if (params.isRefinement) {
    return `${params.prompt}. Keep the track 100% instrumental with zero vocals, no singing, no humming, and no spoken words. Keep clean midrange headroom for a voiceover narrator.`;
  }

  const parts: string[] = [
    'Strictly instrumental background music track only. Zero vocals, no singing, no choir, no humming, no spoken words, and no lyrics.',
    `Musical direction: ${params.prompt}.`,
  ];

  if (params.energy === 'calm') {
    parts.push('Tempo and energy: slow, relaxed, unobtrusive underscore around 75 to 90 BPM.');
  } else if (params.energy === 'upbeat') {
    parts.push('Tempo and energy: energetic, modern driving groove around 112 to 124 BPM.');
  } else {
    parts.push('Tempo and energy: steady, confident mid-tempo beat around 96 to 108 BPM.');
  }

  if (params.durationSeconds && params.durationSeconds > 0) {
    const clamped = Math.max(30, Math.min(300, Math.round(params.durationSeconds)));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    const durationLabel =
      mins > 0
        ? secs > 0
          ? `${mins} minute${mins === 1 ? '' : 's'} ${secs} seconds`
          : `${mins} minute${mins === 1 ? '' : 's'}`
        : `${clamped} seconds`;
    parts.push(
      `Target track length: approximately ${durationLabel} (${clamped} seconds). Designed as a commercial-ready video background bed with balanced EQ and clear midrange headroom so spoken voiceover narration sits cleanly on top.`,
    );
  } else {
    parts.push(
      'Designed as a clean commercial-ready background beat with smooth mix headroom so spoken voiceover sits clearly on top.',
    );
  }

  return parts.join(' ');
}

function classifyMusicError(message: string): { status: number; suggestion: string } {
  const lower = message.toLowerCase();
  if (lower.includes('permission_denied') || lower.includes('api_key_invalid')) {
    return {
      status: 403,
      suggestion: 'Verify that a billing-enabled Gemini API key is configured in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      suggestion: 'API quota limit reached for Lyria. Wait a moment or verify your paid tier billing in Settings > Secrets.',
    };
  }
  if (lower.includes('prohibited') || lower.includes('safety') || lower.includes('blocked')) {
    return {
      status: 400,
      suggestion: 'Avoid naming specific copyrighted songs or artists. Describe instruments, genre, and mood instead.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      suggestion: 'The selected Lyria model was unavailable on this key. Try switching between Lyria 4 and Lyria 3 Clip.',
    };
  }
  return {
    status: 500,
    suggestion: 'Simplify the musical description or switch to Lyria 3 Clip (30s) and try again.',
  };
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let stage = 'auth-check';
  let requestedModel = 'lyria-4';

  try {
    if (!process.env.GEMINI_API_KEY) {
      console.error('[CutReel /api/music/generate] Missing GEMINI_API_KEY');
      return NextResponse.json(
        {
          error: 'GEMINI_API_KEY is not configured on the server.',
          stage,
          modelAttempted: requestedModel,
          suggestion: 'Select a billing-enabled Gemini API key in Settings > Secrets.',
        },
        { status: 500 },
      );
    }

    stage = 'parse-request';
    const body = (await req.json()) as MusicGenerateRequestBody;
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!rawPrompt) {
      return NextResponse.json(
        {
          error: 'Describe the background beat or pick a style preset before generating.',
          stage: 'validate-input',
          modelAttempted: requestedModel,
          suggestion: 'Click a style chip or "Match My Video" to fill a prompt automatically.',
        },
        { status: 400 },
      );
    }

    const model =
      typeof body.model === 'string' && ALLOWED_MUSIC_MODELS.has(body.model)
        ? body.model
        : 'lyria-4';
    requestedModel = model;

    const energy =
      body.energy === 'calm' || body.energy === 'upbeat' ? body.energy : 'mid';
    const durationSeconds =
      typeof body.durationSeconds === 'number' &&
      Number.isFinite(body.durationSeconds) &&
      body.durationSeconds > 0
        ? body.durationSeconds
        : null;
    const previousInteractionId =
      model === 'lyria-4' &&
      typeof body.previousInteractionId === 'string' &&
      body.previousInteractionId.trim().length > 0
        ? body.previousInteractionId.trim()
        : undefined;
    const isRefinement = Boolean(body.isRefinement && previousInteractionId);

    const musicPrompt = buildInstrumentalPrompt({
      prompt: rawPrompt.slice(0, 600),
      energy,
      durationSeconds,
      isRefinement,
    });

    stage = 'call-lyria';
    console.info('[CutReel /api/music/generate] Start', {
      model,
      energy,
      durationSeconds,
      isRefinement,
      promptChars: musicPrompt.length,
    });

    const interaction = await mediaBetaAi.interactions.create({
      model,
      input: musicPrompt,
      ...(previousInteractionId
        ? { previous_interaction_id: previousInteractionId }
        : {}),
      store: model === 'lyria-4',
    });

    stage = 'decode-audio';
    const generatedAudio = interaction.output_audio;
    if (!generatedAudio?.data) {
      throw new Error(
        `Lyria returned no audio output (status: ${interaction.status ?? 'unknown'}).`,
      );
    }

    const mimeType = generatedAudio.mime_type || 'audio/mpeg';
    const audioBuffer = Buffer.from(generatedAudio.data, 'base64');
    const elapsedMs = Date.now() - startedAt;

    console.info('[CutReel /api/music/generate] Success', {
      model,
      mimeType,
      bytes: audioBuffer.byteLength,
      interactionId: interaction.id,
      elapsedMs,
    });

    return new NextResponse(new Uint8Array(audioBuffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Length': String(audioBuffer.byteLength),
        'Cache-Control': 'no-store',
        'X-Music-Model': model,
        'X-Music-Elapsed-Ms': String(elapsedMs),
        ...(interaction.id ? { 'X-Music-Interaction-Id': interaction.id } : {}),
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate background music.';
    const elapsedMs = Date.now() - startedAt;
    const { status, suggestion } = classifyMusicError(message);

    console.error('[CutReel /api/music/generate] Failed', {
      stage,
      model: requestedModel,
      elapsedMs,
      error: message,
    });

    return NextResponse.json(
      {
        error: message,
        stage,
        modelAttempted: requestedModel,
        elapsedMs,
        suggestion,
      },
      { status },
    );
  }
}
