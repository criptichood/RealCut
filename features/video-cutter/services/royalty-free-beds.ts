export interface RoyaltyFreeBedPreset {
  id: string;
  name: string;
  vibe: string;
  bpm: number;
  chords: number[][];
  bassNotes: number[];
  padWave: OscillatorType;
  leadWave: OscillatorType;
  filterHz: number;
  hasDrums: boolean;
  kickPattern: number[];
  hatPattern: number[];
  arpPattern: number[];
}

export const ROYALTY_FREE_BEDS: RoyaltyFreeBedPreset[] = [
  {
    id: 'modern-commercial',
    name: 'Modern Walkthrough',
    vibe: 'Warm Rhodes chords & light groove',
    bpm: 104,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bassNotes: [130.81, 110.0, 87.31, 98.0],
    padWave: 'triangle',
    leadWave: 'sine',
    filterHz: 1500,
    hasDrums: true,
    kickPattern: [1, 0, 0, 0, 0, 0, 1, 0],
    hatPattern: [0, 0, 1, 0, 0, 0, 1, 1],
    arpPattern: [0, 2, 1, 3, 2, 1, 3, 2],
  },
  {
    id: 'clean-tech-pulse',
    name: 'Clean Tech Pulse',
    vibe: 'Crisp pluck arpeggio for explainers',
    bpm: 112,
    chords: [
      [293.66, 369.99, 440.0, 554.37],
      [246.94, 293.66, 369.99, 440.0],
      [196.0, 246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63, 440.0],
    ],
    bassNotes: [146.83, 123.47, 98.0, 110.0],
    padWave: 'sine',
    leadWave: 'triangle',
    filterHz: 1900,
    hasDrums: true,
    kickPattern: [1, 0, 0, 1, 0, 0, 1, 0],
    hatPattern: [0, 1, 0, 1, 0, 1, 0, 1],
    arpPattern: [0, 1, 2, 3, 1, 2, 3, 2],
  },
  {
    id: 'warm-lofi-chill',
    name: 'Warm Lo-Fi Chill',
    vibe: 'Mellow seventh chords & soft beat',
    bpm: 84,
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 349.23],
      [261.63, 329.63, 392.0, 493.88],
    ],
    bassNotes: [110.0, 87.31, 98.0, 130.81],
    padWave: 'triangle',
    leadWave: 'sine',
    filterHz: 1150,
    hasDrums: true,
    kickPattern: [1, 0, 0, 0, 0, 1, 0, 0],
    hatPattern: [0, 0, 1, 0, 0, 0, 1, 0],
    arpPattern: [0, 1, 3, 2, 0, 2, 1, 3],
  },
  {
    id: 'minimal-corporate-air',
    name: 'Minimal Studio Air',
    vibe: 'Subtle ambient bed built for voiceover',
    bpm: 94,
    chords: [
      [261.63, 329.63, 392.0],
      [246.94, 293.66, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
    ],
    bassNotes: [130.81, 123.47, 110.0, 87.31],
    padWave: 'sine',
    leadWave: 'sine',
    filterHz: 1200,
    hasDrums: false,
    kickPattern: [0, 0, 0, 0, 0, 0, 0, 0],
    hatPattern: [0, 0, 0, 0, 0, 0, 0, 0],
    arpPattern: [0, 1, 2, 1, 0, 2, 1, 2],
  },
  {
    id: 'upbeat-social-groove',
    name: 'Upbeat Social Groove',
    vibe: 'Energetic bounce for reels & promos',
    bpm: 118,
    chords: [
      [246.94, 311.13, 369.99, 440.0],
      [196.0, 246.94, 293.66, 369.99],
      [220.0, 277.18, 329.63, 440.0],
      [293.66, 369.99, 440.0, 554.37],
    ],
    bassNotes: [123.47, 98.0, 110.0, 146.83],
    padWave: 'sawtooth',
    leadWave: 'triangle',
    filterHz: 1650,
    hasDrums: true,
    kickPattern: [1, 0, 0, 1, 1, 0, 1, 0],
    hatPattern: [0, 1, 1, 1, 0, 1, 1, 1],
    arpPattern: [0, 2, 3, 1, 2, 3, 1, 0],
  },
  {
    id: 'cinematic-calm',
    name: 'Cinematic Calm',
    vibe: 'Deep warm underscore for storytelling',
    bpm: 74,
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 196.0, 246.94, 293.66],
      [130.81, 196.0, 246.94, 329.63],
      [146.83, 220.0, 293.66, 369.99],
    ],
    bassNotes: [98.0, 82.41, 65.41, 73.42],
    padWave: 'triangle',
    leadWave: 'sine',
    filterHz: 950,
    hasDrums: false,
    kickPattern: [0, 0, 0, 0, 0, 0, 0, 0],
    hatPattern: [0, 0, 0, 0, 0, 0, 0, 0],
    arpPattern: [0, 3, 2, 1, 0, 2, 3, 1],
  },
];

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const dataSize = length * numChannels * bytesPerSample;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c += 1) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([ab], { type: 'audio/wav' });
}

function createNoiseBuffer(ctx: OfflineAudioContext): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * 0.08);
  const buf = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buf;
}

/**
 * Synthesizes an original, 100% client-generated instrumental WAV loop
 * with zero third-party samples or licensing restrictions.
 */
export async function synthesizeRoyaltyFreeBed(
  preset: RoyaltyFreeBedPreset,
  targetDurationSeconds = 24,
): Promise<{ blob: Blob; duration: number; fileName: string }> {
  const sampleRate = 24000;
  const barSeconds = (60 / preset.bpm) * 4;
  const cycleSeconds = barSeconds * preset.chords.length;
  const cycles = Math.max(1, Math.min(6, Math.ceil(targetDurationSeconds / cycleSeconds)));
  const totalDuration = Math.min(90, Math.round(cycles * cycleSeconds * 100) / 100);

  const ctx = new OfflineAudioContext(
    2,
    Math.ceil(totalDuration * sampleRate),
    sampleRate,
  );

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.001, 0);
  master.gain.linearRampToValueAtTime(0.75, 0.35);
  master.gain.setValueAtTime(0.75, Math.max(0.4, totalDuration - 0.6));
  master.gain.linearRampToValueAtTime(0.001, totalDuration);

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.setValueAtTime(preset.filterHz, 0);
  lowpass.Q.setValueAtTime(0.8, 0);

  lowpass.connect(master);
  master.connect(ctx.destination);

  const noiseBuf = preset.hasDrums ? createNoiseBuffer(ctx) : null;
  const eighth = barSeconds / 8;
  const totalBars = Math.ceil(totalDuration / barSeconds);

  for (let bar = 0; bar < totalBars; bar += 1) {
    const barStart = bar * barSeconds;
    if (barStart >= totalDuration) break;
    const chordIndex = bar % preset.chords.length;
    const chord = preset.chords[chordIndex];
    const bassFreq = preset.bassNotes[chordIndex];

    // Warm chord pad
    for (let n = 0; n < chord.length; n += 1) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = preset.padWave;
      osc.frequency.setValueAtTime(chord[n], barStart);
      osc.detune.setValueAtTime((n % 2 === 0 ? -1 : 1) * 4, barStart);

      const peak = 0.085 / Math.sqrt(chord.length);
      gain.gain.setValueAtTime(0.0001, barStart);
      gain.gain.linearRampToValueAtTime(peak, barStart + 0.14);
      gain.gain.exponentialRampToValueAtTime(
        peak * 0.55,
        Math.min(totalDuration, barStart + barSeconds * 0.85),
      );
      gain.gain.linearRampToValueAtTime(
        0.0001,
        Math.min(totalDuration, barStart + barSeconds),
      );

      osc.connect(gain);
      gain.connect(lowpass);
      osc.start(barStart);
      osc.stop(Math.min(totalDuration, barStart + barSeconds + 0.02));
    }

    // Sub/warm bass anchor
    const bassOsc = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bassOsc.type = 'sine';
    bassOsc.frequency.setValueAtTime(bassFreq, barStart);
    bassGain.gain.setValueAtTime(0.0001, barStart);
    bassGain.gain.linearRampToValueAtTime(0.22, barStart + 0.05);
    bassGain.gain.exponentialRampToValueAtTime(
      0.08,
      Math.min(totalDuration, barStart + barSeconds * 0.9),
    );
    bassGain.gain.linearRampToValueAtTime(
      0.0001,
      Math.min(totalDuration, barStart + barSeconds),
    );
    bassOsc.connect(bassGain);
    bassGain.connect(master);
    bassOsc.start(barStart);
    bassOsc.stop(Math.min(totalDuration, barStart + barSeconds + 0.02));

    // Gentle rhythmic plucks + optional soft percussion
    for (let step = 0; step < 8; step += 1) {
      const t = barStart + step * eighth;
      if (t >= totalDuration - 0.05) break;

      const noteIdx = preset.arpPattern[step] % chord.length;
      const pluckOsc = ctx.createOscillator();
      const pluckGain = ctx.createGain();
      pluckOsc.type = preset.leadWave;
      pluckOsc.frequency.setValueAtTime(chord[noteIdx] * 2, t);
      pluckGain.gain.setValueAtTime(0.0001, t);
      pluckGain.gain.linearRampToValueAtTime(0.042, t + 0.015);
      pluckGain.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.28, eighth * 0.95));
      pluckOsc.connect(pluckGain);
      pluckGain.connect(lowpass);
      pluckOsc.start(t);
      pluckOsc.stop(t + Math.min(0.3, eighth));

      if (preset.hasDrums && preset.kickPattern[step]) {
        const kickOsc = ctx.createOscillator();
        const kickGain = ctx.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(118, t);
        kickOsc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        kickGain.gain.setValueAtTime(0.26, t);
        kickGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        kickOsc.connect(kickGain);
        kickGain.connect(master);
        kickOsc.start(t);
        kickOsc.stop(t + 0.16);
      }

      if (preset.hasDrums && noiseBuf && preset.hatPattern[step]) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(6200, t);
        const hatGain = ctx.createGain();
        hatGain.gain.setValueAtTime(0.032, t);
        hatGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
        src.connect(hp);
        hp.connect(hatGain);
        hatGain.connect(master);
        src.start(t);
        src.stop(t + 0.055);
      }
    }
  }

  const rendered = await ctx.startRendering();
  const blob = encodeAudioBufferToWav(rendered);
  return {
    blob,
    duration: totalDuration,
    fileName: `${preset.name} (Royalty-Free Bed).wav`,
  };
}
