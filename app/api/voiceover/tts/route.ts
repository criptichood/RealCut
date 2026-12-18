import { NextRequest, NextResponse } from 'next/server';
import { audioAi } from '@/lib/gemini';

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const ALLOWED_MODELS = new Set([
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
]);

interface TtsRequestBody {
  text?: unknown;
  voice?: unknown;
  model?: unknown;
  style?: unknown;
  clipPosition?: unknown;
  targetDurationSeconds?: unknown;
}

function buildDeliveryStyle(params: {
  style: string;
  clipPosition: string;
  targetDurationSeconds: number | null;
}): string {
  const parts: string[] = [];
  if (params.style) {
    parts.push(params.style);
  } else {
    parts.push('Clear, natural, steady video narrator');
  }

  if (params.clipPosition === 'opening') {
    parts.push('warm engaging opening tone, steady pace ready to continue');
  } else if (params.clipPosition === 'middle') {
    parts.push('seamless mid-narration continuity, consistent pitch and cadence');
  } else if (params.clipPosition === 'closing') {
    parts.push('natural concluding cadence with a gentle downward inflection at the end');
  }

  if (params.targetDurationSeconds && params.targetDurationSeconds > 0) {
    parts.push(
      `crisp pacing to finish cleanly within ${params.targetDurationSeconds.toFixed(1)} seconds`,
    );
  }

  return parts.join('; ');
}

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  let stage = 'parse-request';
  let requestedModel = 'gemini-3.8-flash-lite-tts';
  let requestedVoice = 'Kore';

  try {
    if (!process.env.GEMINI_API_KEY) {
      console.error('[CutReel /api/voiceover/tts] Missing GEMINI_API_KEY');
      return NextResponse.json(
        {
          error: 'GEMINI_API_KEY is not configured on the server.',
          stage: 'auth-check',
          modelAttempted: requestedModel,
          suggestion: 'Add GEMINI_API_KEY to your server secrets and restart.',
        },
        { status: 500 },
      );
    }

    const body = (await req.json()) as TtsRequestBody;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      return NextResponse.json(
        { error: 'Please enter a voiceover script before generating audio.' },
        { status: 400 },
      );
    }
    if (text.length > 2000) {
      return NextResponse.json(
        { error: 'Voiceover script is too long (maximum 2,000 characters).' },
        { status: 400 },
      );
    }

    const voice =
      typeof body.voice === 'string' && ALLOWED_VOICES.has(body.voice)
        ? body.voice
        : 'Kore';
    const model =
      typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
        ? body.model
        : 'gemini-3.8-flash-lite-tts';
    requestedVoice = voice;
    requestedModel = model;
    const style =
      typeof body.style === 'string' ? body.style.trim().slice(0, 240) : '';
    const clipPosition =
      typeof body.clipPosition === 'string' ? body.clipPosition : 'solo';
    const targetDurationSeconds =
      typeof body.targetDurationSeconds === 'number' &&
      Number.isFinite(body.targetDurationSeconds) &&
      body.targetDurationSeconds > 0
        ? body.targetDurationSeconds
        : null;

    const combinedStyle = buildDeliveryStyle({
      style,
      clipPosition,
      targetDurationSeconds,
    });

    stage = 'call-gemini-tts';
    console.info('[CutReel /api/voiceover/tts] Start', {
      model,
      voice,
      chars: text.length,
      clipPosition,
      targetDurationSeconds,
    });

    const interaction = await audioAi.interactions.create({
      model,
      input: [
        {
          type: 'text',
          text,
          annotations: [
            {
              type: 'speech_metadata',
              style: combinedStyle,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'en-US',
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error('Gemini TTS returned no audio data.');
    }

    const elapsedMs = Date.now() - startedAt;
    console.info('[CutReel /api/voiceover/tts] Success', {
      model,
      voice,
      elapsedMs,
      audioChars: audio.data.length,
    });

    return NextResponse.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice,
      model,
      elapsedMs,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to generate voiceover audio.';
    const elapsedMs = Date.now() - startedAt;
    console.error('[CutReel /api/voiceover/tts] Failed', {
      stage,
      model: requestedModel,
      voice: requestedVoice,
      elapsedMs,
      error: message,
    });
    return NextResponse.json(
      {
        error: message,
        stage,
        modelAttempted: requestedModel,
        elapsedMs,
        suggestion:
          'Check your script text or switch between Flash Lite TTS and Flash TTS, then retry.',
      },
      { status: 500 },
    );
  }
}
