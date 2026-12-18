import type {
  BackgroundAudioTrack,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';

export interface ExportAudioMixer {
  audioTracks: MediaStreamTrack[];
  startSegmentAudio: (segment: TimelineSegment) => () => void;
  dispose: () => Promise<void>;
}

/**
 * Sets up a silent Web Audio routing graph for MediaRecorder that respects
 * original-audio mute toggles and mixes per-clip Gemini voiceovers + background music.
 */
export async function createExportAudioMixer(params: {
  video: HTMLVideoElement | null;
  projectMutedOriginal?: boolean;
  voiceovers?: Record<string, VoiceoverAsset>;
  backgroundAudio?: BackgroundAudioTrack | null;
}): Promise<ExportAudioMixer | null> {
  const { video, projectMutedOriginal, voiceovers, backgroundAudio } = params;

  const AudioContextCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextCtor) {
    if (video) video.muted = true;
    return null;
  }

  let audioCtx: AudioContext | null = null;
  try {
    audioCtx = new AudioContextCtor();
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const destination = audioCtx.createMediaStreamDestination();
    let sourceGain: GainNode | null = null;
    if (video) {
      const sourceNode = audioCtx.createMediaElementSource(video);
      sourceGain = audioCtx.createGain();
      sourceGain.gain.value = projectMutedOriginal ? 0 : 1;
      sourceNode.connect(sourceGain);
      sourceGain.connect(destination);
      video.muted = false;
    }

    const decodedVoiceovers = new Map<string, AudioBuffer>();
    if (voiceovers) {
      for (const [segmentId, asset] of Object.entries(voiceovers)) {
        try {
          const arr = await asset.blob.arrayBuffer();
          const buf = await audioCtx.decodeAudioData(arr.slice(0));
          decodedVoiceovers.set(segmentId, buf);
        } catch {
          // Skip undecodable voiceover clip
        }
      }
    }

    let decodedBg: AudioBuffer | null = null;
    if (backgroundAudio && !backgroundAudio.muted && backgroundAudio.volume > 0) {
      try {
        const arr = await backgroundAudio.blob.arrayBuffer();
        decodedBg = await audioCtx.decodeAudioData(arr.slice(0));
      } catch {
        decodedBg = null;
      }
    }

    const activeCtx = audioCtx;
    const startSegmentAudio = (segment: TimelineSegment) => {
      if (sourceGain) {
        const muteOriginal =
          Boolean(projectMutedOriginal) ||
          Boolean(segment.muteOriginalAudio) ||
          segment.mediaType === 'image';
        sourceGain.gain.setValueAtTime(
          muteOriginal ? 0 : 1,
          activeCtx.currentTime,
        );
      }

      const runningSources: AudioBufferSourceNode[] = [];

      const voBuffer = decodedVoiceovers.get(segment.id);
      if (voBuffer) {
        const voSource = activeCtx.createBufferSource();
        voSource.buffer = voBuffer;
        const voGain = activeCtx.createGain();
        voGain.gain.value = 1;
        voSource.connect(voGain);
        voGain.connect(destination);
        voSource.start(activeCtx.currentTime);
        runningSources.push(voSource);
      }

      if (decodedBg && backgroundAudio && !backgroundAudio.muted) {
        const bgSource = activeCtx.createBufferSource();
        bgSource.buffer = decodedBg;
        bgSource.loop = true;
        const bgGain = activeCtx.createGain();
        bgGain.gain.value = Math.min(1, Math.max(0, backgroundAudio.volume));
        bgSource.connect(bgGain);
        bgGain.connect(destination);
        const bgOffset =
          decodedBg.duration > 0 ? segment.startTime % decodedBg.duration : 0;
        bgSource.start(activeCtx.currentTime, bgOffset);
        runningSources.push(bgSource);
      }

      return () => {
        for (const src of runningSources) {
          try {
            src.stop();
            src.disconnect();
          } catch {
            // Already stopped
          }
        }
      };
    };

    return {
      audioTracks: destination.stream.getAudioTracks(),
      startSegmentAudio,
      dispose: async () => {
        if (activeCtx.state !== 'closed') {
          await activeCtx.close().catch(() => undefined);
        }
      },
    };
  } catch {
    if (video) video.muted = true;
    if (audioCtx && audioCtx.state !== 'closed') {
      await audioCtx.close().catch(() => undefined);
    }
    return null;
  }
}
