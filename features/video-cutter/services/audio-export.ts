import JSZip from 'jszip';
import type {
  BackgroundAudioTrack,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';
import { sanitizeFileName } from '../utils/timecode';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function getAudioExt(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('webm')) return 'webm';
  return 'wav';
}

function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(Math.min(999, ms)).padStart(3, '0')}`;
}

export function buildSrtTranscript(
  segments: TimelineSegment[],
  voiceovers: Record<string, VoiceoverAsset>,
): string {
  const activeSegments = segments.filter((s) => s.enabled);
  const blocks: string[] = [];
  let cueIndex = 1;

  for (const seg of activeSegments) {
    const text = (
      seg.voiceoverScript?.trim() ||
      voiceovers[seg.id]?.script?.trim() ||
      ''
    ).trim();
    if (!text) continue;

    blocks.push(
      `${cueIndex}\n${formatSrtTime(seg.startTime)} --> ${formatSrtTime(seg.endTime)}\n${text}`,
    );
    cueIndex += 1;
  }

  return blocks.join('\n\n') + (blocks.length > 0 ? '\n' : '');
}

export function downloadSrtTranscript(
  projectName: string,
  segments: TimelineSegment[],
  voiceovers: Record<string, VoiceoverAsset>,
): void {
  const srt = buildSrtTranscript(segments, voiceovers);
  if (!srt.trim()) return;
  const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${sanitizeFileName(projectName)}_transcript.srt`);
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = Array.from({ length: numChannels }, (_, idx) =>
    buffer.getChannelData(idx),
  );

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    for (let ch = 0; ch < numChannels; ch += 1) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(
        offset,
        sample < 0 ? sample * 0x8000 : sample * 0x7fff,
        true,
      );
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Renders all generated/recorded clip voiceovers placed at their exact timeline
 * start timestamps into a single lossless WAV track ready for external video editors.
 */
export async function renderAlignedVoiceoverWav(
  segments: TimelineSegment[],
  voiceovers: Record<string, VoiceoverAsset>,
  totalDuration: number,
): Promise<Blob> {
  const sampleRate = 24000;
  const activeWithVo = segments.filter((s) => s.enabled && Boolean(voiceovers[s.id]));
  if (activeWithVo.length === 0) {
    throw new Error('Generate or record at least one voiceover before exporting audio.');
  }

  const maxEnd = Math.max(
    totalDuration,
    ...activeWithVo.map((s) => s.startTime + (voiceovers[s.id]?.duration ?? 0)),
  );
  const totalSamples = Math.max(sampleRate, Math.ceil(maxEnd * sampleRate));
  const offline = new OfflineAudioContext(1, totalSamples, sampleRate);

  for (const seg of activeWithVo) {
    const asset = voiceovers[seg.id];
    if (!asset) continue;
    try {
      const arr = await asset.blob.arrayBuffer();
      const decoded = await offline.decodeAudioData(arr.slice(0));
      const src = offline.createBufferSource();
      src.buffer = decoded;
      src.connect(offline.destination);
      src.start(Math.max(0, seg.startTime));
    } catch {
      // Skip undecodable audio asset
    }
  }

  const renderedBuffer = await offline.startRendering();
  return encodeAudioBufferToWav(renderedBuffer);
}

export async function downloadAlignedVoiceoverWav(
  projectName: string,
  segments: TimelineSegment[],
  voiceovers: Record<string, VoiceoverAsset>,
  totalDuration: number,
): Promise<void> {
  const wavBlob = await renderAlignedVoiceoverWav(
    segments,
    voiceovers,
    totalDuration,
  );
  triggerDownload(wavBlob, `${sanitizeFileName(projectName)}_voiceover_aligned.wav`);
}

/**
 * Packages separate numbered clip voiceover audio files, one timeline-aligned
 * full WAV track, an SRT transcript, and a readable script sheet into a ZIP.
 */
export async function downloadAudioPackZip(params: {
  projectName: string;
  segments: TimelineSegment[];
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  totalDuration: number;
}): Promise<void> {
  const { projectName, segments, voiceovers, backgroundAudio, totalDuration } =
    params;
  const activeSegments = segments.filter((s) => s.enabled);
  const slug = sanitizeFileName(projectName);

  const zip = new JSZip();
  const root = zip.folder(`${slug}_audio_pack`);
  if (!root) return;

  const clipsFolder = root.folder('separate_clip_voiceovers');
  const scriptLines: string[] = [
    `Project: ${projectName}`,
    `Active Shots: ${activeSegments.length}`,
    '',
  ];

  let voCount = 0;
  activeSegments.forEach((seg, idx) => {
    const order = String(idx + 1).padStart(2, '0');
    const asset = voiceovers[seg.id];
    scriptLines.push(
      `#${order} ${seg.title} (${seg.startTime.toFixed(2)}s - ${seg.endTime.toFixed(2)}s)`,
    );
    if (seg.sceneSummary) {
      scriptLines.push(`  Scene: ${seg.sceneSummary}`);
    }
    if (seg.voiceoverScript?.trim()) {
      scriptLines.push(`  Script: ${seg.voiceoverScript.trim()}`);
    }
    if (seg.soundCue) {
      scriptLines.push(`  Sound Cue: ${seg.soundCue}`);
    }
    scriptLines.push('');

    if (asset && clipsFolder) {
      const ext = getAudioExt(asset.mimeType);
      clipsFolder.file(
        `${order}_${sanitizeFileName(seg.title)}.${ext}`,
        asset.blob,
      );
      voCount += 1;
    }
  });

  if (voCount > 0) {
    try {
      const alignedWav = await renderAlignedVoiceoverWav(
        activeSegments,
        voiceovers,
        totalDuration,
      );
      root.file(`${slug}_full_voiceover_aligned.wav`, alignedWav);
    } catch {
      // Still export individual clips even if OfflineAudioContext fails
    }
  }

  const srt = buildSrtTranscript(activeSegments, voiceovers);
  if (srt.trim()) {
    root.file(`${slug}_transcript.srt`, srt);
  }
  root.file(`${slug}_script_and_cues.txt`, scriptLines.join('\n'));

  if (backgroundAudio) {
    const bgExt = getAudioExt(backgroundAudio.mimeType);
    root.file(`background_track.${bgExt}`, backgroundAudio.blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(zipBlob, `${slug}_audio_pack.zip`);
}
