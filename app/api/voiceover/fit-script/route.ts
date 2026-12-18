import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';

interface FitScriptRequestBody {
  script?: unknown;
  targetDurationSeconds?: unknown;
  style?: unknown;
  contextBefore?: unknown;
  contextAfter?: unknown;
}

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured on the server.' },
        { status: 500 },
      );
    }

    const body = (await req.json()) as FitScriptRequestBody;
    const script = typeof body.script === 'string' ? body.script.trim() : '';
    const targetDurationSeconds =
      typeof body.targetDurationSeconds === 'number' &&
      Number.isFinite(body.targetDurationSeconds)
        ? body.targetDurationSeconds
        : 0;

    if (!script) {
      return NextResponse.json(
        { error: 'Provide a script to fit to the clip duration.' },
        { status: 400 },
      );
    }
    if (targetDurationSeconds < 0.5 || targetDurationSeconds > 300) {
      return NextResponse.json(
        { error: 'Target clip duration must be between 0.5s and 300s.' },
        { status: 400 },
      );
    }

    const style =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim().slice(0, 180)
        : 'Natural, crisp video narration';
    const contextBefore =
      typeof body.contextBefore === 'string'
        ? body.contextBefore.trim().slice(0, 300)
        : '';
    const contextAfter =
      typeof body.contextAfter === 'string'
        ? body.contextAfter.trim().slice(0, 300)
        : '';

    // ~2.3 words per second leaves comfortable breathing room inside the clip
    const maxWords = Math.max(2, Math.floor(targetDurationSeconds * 2.25));
    const minWords = Math.max(1, Math.floor(maxWords * 0.65));

    const promptLines = [
      'You are an expert video voiceover script editor.',
      `Rewrite and tighten the voiceover script below so a human narrator can speak it naturally within ${targetDurationSeconds.toFixed(1)} seconds.`,
      `Hard limit: ${minWords} to ${maxWords} words maximum (never exceed ${maxWords} words).`,
      `Tone/style: ${style}.`,
      'Preserve the core message and punchy rhythm. Return ONLY the rewritten spoken script text with no quotes, labels, timestamps, or commentary.',
    ];

    if (contextBefore) {
      promptLines.push(`Previous clip line (for smooth continuity): "${contextBefore}"`);
    }
    if (contextAfter) {
      promptLines.push(`Next clip line (for smooth transition): "${contextAfter}"`);
    }
    promptLines.push(`Original script to shorten:\n${script}`);

    const prompt = promptLines.join('\n\n');

    const callModel = async (model: string, timeoutMs: number) => {
      let timerId: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          ai.interactions.create({
            model,
            input: prompt,
            generation_config: {
              thinking_level:
                model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low',
            },
            store: false,
          }),
          new Promise<never>((_, reject) => {
            timerId = setTimeout(
              () => reject(new Error('Script fitter timed out under high demand.')),
              timeoutMs,
            );
          }),
        ]);
      } finally {
        if (timerId) clearTimeout(timerId);
      }
    };

    let interaction;
    try {
      interaction = await callModel('gemini-3.5-flash-lite', 15_000);
    } catch {
      interaction = await callModel('gemini-4-hydrogen', 15_000);
    }

    const rawText = (interaction.output_text ?? '').trim();
    const fittedScript = rawText.replace(/^["'“”]+|["'“”]+$/g, '').trim();

    if (!fittedScript) {
      return NextResponse.json(
        { error: 'Could not generate a shortened script. Please try again.' },
        { status: 502 },
      );
    }

    const wordCount = fittedScript.split(/\s+/).filter(Boolean).length;
    return NextResponse.json({
      fittedScript,
      wordCount,
      maxWords,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to fit voiceover script.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
