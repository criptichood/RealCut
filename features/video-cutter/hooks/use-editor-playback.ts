'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BackgroundAudioTrack,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';
import {
  isImageSegment,
  timelineTimeToSourceVideoTime,
} from '../utils/timeline-sequence';

function findSegmentAtTime(
  segments: TimelineSegment[],
  time: number,
): TimelineSegment | null {
  return (
    segments.find(
      (seg) => time >= seg.startTime - 0.03 && time <= seg.endTime + 0.03,
    ) ?? null
  );
}

export function useEditorPlayback(params: {
  duration: number;
  videoUrl: string | null;
  segments: TimelineSegment[];
  primarySegment: TimelineSegment | null;
  projectMutedOriginal: boolean;
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  onSyncSegmentForTime: (time: number) => void;
}) {
  const {
    duration,
    segments,
    primarySegment,
    projectMutedOriginal,
    voiceovers,
    backgroundAudio,
    onSyncSegmentForTime,
  } = params;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const targetTimeRef = useRef<number>(0);
  const isScrubbingRef = useRef<boolean>(false);
  const isPlayingRef = useRef<boolean>(false);

  const voAudioRef = useRef<HTMLAudioElement | null>(null);
  const voActiveSegmentIdRef = useRef<string | null>(null);
  const voObjectUrlRef = useRef<string | null>(null);

  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgObjectUrlRef = useRef<string | null>(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [loopSelected, setLoopSelected] = useState(false);

  const stopVoiceoverAudio = useCallback(() => {
    if (voAudioRef.current) voAudioRef.current.pause();
  }, []);

  const stopBackgroundAudio = useCallback(() => {
    if (bgAudioRef.current) bgAudioRef.current.pause();
  }, []);

  // Keep background audio HTMLAudioElement synchronized with track
  useEffect(() => {
    if (bgObjectUrlRef.current) {
      URL.revokeObjectURL(bgObjectUrlRef.current);
      bgObjectUrlRef.current = null;
    }
    if (bgAudioRef.current) {
      bgAudioRef.current.pause();
      bgAudioRef.current = null;
    }

    if (!backgroundAudio?.blob) return;
    const url = URL.createObjectURL(backgroundAudio.blob);
    bgObjectUrlRef.current = url;
    const audio = new Audio(url);
    audio.loop = true;
    audio.volume = Math.min(1, Math.max(0, backgroundAudio.volume));
    audio.muted = backgroundAudio.muted || isMuted;
    bgAudioRef.current = audio;

    return () => {
      audio.pause();
      URL.revokeObjectURL(url);
      if (bgObjectUrlRef.current === url) bgObjectUrlRef.current = null;
      if (bgAudioRef.current === audio) bgAudioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backgroundAudio?.blob]);

  useEffect(() => {
    const audio = bgAudioRef.current;
    if (!audio || !backgroundAudio) return;
    audio.volume = Math.min(1, Math.max(0, backgroundAudio.volume));
    audio.muted = backgroundAudio.muted || isMuted;
  }, [backgroundAudio, isMuted]);

  useEffect(() => {
    return () => {
      if (voAudioRef.current) voAudioRef.current.pause();
      if (voObjectUrlRef.current) URL.revokeObjectURL(voObjectUrlRef.current);
    };
  }, []);

  const durationRef = useRef(duration);
  const segmentsRef = useRef(segments);
  const voiceoversRef = useRef(voiceovers);
  const projectMutedRef = useRef(projectMutedOriginal);
  const previewMutedRef = useRef(isMuted);
  const loopSelectedRef = useRef(loopSelected);
  const primarySegmentRef = useRef(primarySegment);
  const onSyncSegmentRef = useRef(onSyncSegmentForTime);

  useEffect(() => {
    durationRef.current = duration;
    segmentsRef.current = segments;
    voiceoversRef.current = voiceovers;
    projectMutedRef.current = projectMutedOriginal;
    previewMutedRef.current = isMuted;
    loopSelectedRef.current = loopSelected;
    primarySegmentRef.current = primarySegment;
    onSyncSegmentRef.current = onSyncSegmentForTime;
  }, [
    duration,
    isMuted,
    loopSelected,
    onSyncSegmentForTime,
    primarySegment,
    projectMutedOriginal,
    segments,
    voiceovers,
  ]);

  const syncVideoElementForTimeline = useCallback(
    (t: number, playing: boolean) => {
      const video = videoRef.current;
      if (!video) return;
      const seg = findSegmentAtTime(segmentsRef.current, t);

      if (!seg || isImageSegment(seg)) {
        if (!video.paused) video.pause();
        return;
      }

      const sourceTime = timelineTimeToSourceVideoTime(seg, t);
      if (Math.abs(video.currentTime - sourceTime) > (playing ? 0.28 : 0.04)) {
        video.currentTime = sourceTime;
      }

      if (playing && video.paused) {
        video.play().catch(() => undefined);
      } else if (!playing && !video.paused) {
        video.pause();
      }
    },
    [],
  );

  const syncAuxiliaryAudio = useCallback((t: number, playing: boolean) => {
    const video = videoRef.current;
    const currentSeg = findSegmentAtTime(segmentsRef.current, t);
    const shouldMuteOriginal =
      previewMutedRef.current ||
      projectMutedRef.current ||
      Boolean(currentSeg?.muteOriginalAudio) ||
      isImageSegment(currentSeg);

    if (video && video.muted !== shouldMuteOriginal) {
      video.muted = shouldMuteOriginal;
    }

    const bgAudio = bgAudioRef.current;
    if (bgAudio) {
      if (playing && !previewMutedRef.current) {
        if (bgAudio.paused) {
          if (bgAudio.duration > 0) {
            bgAudio.currentTime = t % bgAudio.duration;
          }
          bgAudio.play().catch(() => undefined);
        }
      } else if (!bgAudio.paused) {
        bgAudio.pause();
      }
    }

    if (!playing || previewMutedRef.current || !currentSeg) {
      if (voAudioRef.current && !voAudioRef.current.paused) {
        voAudioRef.current.pause();
      }
      return;
    }

    const vo = voiceoversRef.current[currentSeg.id];
    if (!vo) {
      if (voAudioRef.current && !voAudioRef.current.paused) {
        voAudioRef.current.pause();
      }
      voActiveSegmentIdRef.current = null;
      return;
    }

    const expectedOffset = Math.max(0, t - currentSeg.startTime);
    if (expectedOffset >= vo.duration - 0.04) {
      if (voAudioRef.current && !voAudioRef.current.paused) {
        voAudioRef.current.pause();
      }
      return;
    }

    if (voActiveSegmentIdRef.current !== currentSeg.id || !voAudioRef.current) {
      if (voAudioRef.current) voAudioRef.current.pause();
      if (voObjectUrlRef.current) URL.revokeObjectURL(voObjectUrlRef.current);
      const url = URL.createObjectURL(vo.blob);
      voObjectUrlRef.current = url;
      const audio = new Audio(url);
      audio.currentTime = expectedOffset;
      voAudioRef.current = audio;
      voActiveSegmentIdRef.current = currentSeg.id;
      audio.play().catch(() => undefined);
      return;
    }

    const audio = voAudioRef.current;
    if (Math.abs(audio.currentTime - expectedOffset) > 0.28) {
      audio.currentTime = expectedOffset;
    }
    if (audio.paused) {
      audio.play().catch(() => undefined);
    }
  }, []);

  const stopPlayback = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    stopVoiceoverAudio();
    stopBackgroundAudio();
  }, [stopBackgroundAudio, stopVoiceoverAudio]);

  const seekMainVideo = useCallback(
    (time: number) => {
      const clamped = Math.min(duration, Math.max(0, time));
      targetTimeRef.current = clamped;
      setCurrentTime(clamped);
      syncVideoElementForTimeline(clamped, isPlayingRef.current);
      syncAuxiliaryAudio(clamped, isPlayingRef.current);
    },
    [duration, syncAuxiliaryAudio, syncVideoElementForTimeline],
  );

  const handleScrubStart = useCallback(
    (time: number) => {
      isScrubbingRef.current = true;
      stopPlayback();
      const clamped = Math.min(duration, Math.max(0, time));
      targetTimeRef.current = clamped;
      setCurrentTime(clamped);
      syncVideoElementForTimeline(clamped, false);
      onSyncSegmentForTime(clamped);
    },
    [duration, onSyncSegmentForTime, stopPlayback, syncVideoElementForTimeline],
  );

  const handleScrubMove = useCallback(
    (time: number) => {
      const clamped = Math.min(duration, Math.max(0, time));
      targetTimeRef.current = clamped;
      setCurrentTime(clamped);
      syncVideoElementForTimeline(clamped, false);
      onSyncSegmentForTime(clamped);
    },
    [duration, onSyncSegmentForTime, syncVideoElementForTimeline],
  );

  const handleScrubEnd = useCallback(
    (finalTime: number) => {
      isScrubbingRef.current = false;
      const clamped = Math.min(duration, Math.max(0, finalTime));
      targetTimeRef.current = clamped;
      setCurrentTime(clamped);
      syncVideoElementForTimeline(clamped, false);
      stopVoiceoverAudio();
      stopBackgroundAudio();
      onSyncSegmentForTime(clamped);
    },
    [
      duration,
      onSyncSegmentForTime,
      stopBackgroundAudio,
      stopVoiceoverAudio,
      syncVideoElementForTimeline,
    ],
  );

  const handleJumpToTime = useCallback(
    (time: number) => {
      stopPlayback();
      seekMainVideo(time);
      onSyncSegmentForTime(time);
    },
    [onSyncSegmentForTime, seekMainVideo, stopPlayback],
  );

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      stopPlayback();
      return;
    }

    let desiredStart = targetTimeRef.current;
    if (loopSelected && primarySegment) {
      const outsideSelected =
        desiredStart < primarySegment.startTime - 0.05 ||
        desiredStart >= primarySegment.endTime - 0.05;
      if (outsideSelected) desiredStart = primarySegment.startTime;
    } else {
      const firstSeg = segments[0];
      const lastSeg = segments[segments.length - 1];
      if (lastSeg && desiredStart >= lastSeg.endTime - 0.05) {
        desiredStart = firstSeg ? firstSeg.startTime : 0;
      } else if (!findSegmentAtTime(segments, desiredStart)) {
        const nextSeg = segments.find((s) => s.startTime > desiredStart);
        desiredStart = nextSeg
          ? nextSeg.startTime
          : firstSeg
            ? firstSeg.startTime
            : 0;
      }
    }

    targetTimeRef.current = desiredStart;
    setCurrentTime(desiredStart);
    isPlayingRef.current = true;
    setIsPlaying(true);
    syncVideoElementForTimeline(desiredStart, true);
    syncAuxiliaryAudio(desiredStart, true);
  }, [
    loopSelected,
    primarySegment,
    segments,
    stopPlayback,
    syncAuxiliaryAudio,
    syncVideoElementForTimeline,
  ]);

  const stepPlayhead = useCallback(
    (delta: number) => {
      handleJumpToTime(targetTimeRef.current + delta);
    },
    [handleJumpToTime],
  );

  // Unified virtual timeline clock supporting linear video, reordered cuts, and image slides
  useEffect(() => {
    if (!isPlaying) return;

    let rafId = 0;
    let lastStamp = performance.now();

    const tick = (now: number) => {
      if (!isPlayingRef.current || isScrubbingRef.current) return;
      const dt = Math.min(0.1, Math.max(0, (now - lastStamp) / 1000));
      lastStamp = now;

      let nextT = targetTimeRef.current + dt;
      const activeSeg = primarySegmentRef.current;
      const allSegs = segmentsRef.current;
      const totalDur = durationRef.current;

      if (loopSelectedRef.current && activeSeg) {
        if (nextT >= activeSeg.endTime - 0.015) {
          nextT = activeSeg.startTime;
        }
      } else if (allSegs.length > 0) {
        const hit = findSegmentAtTime(allSegs, nextT);
        if (!hit) {
          const nextSeg = allSegs.find((seg) => seg.startTime > nextT);
          if (nextSeg) {
            nextT = nextSeg.startTime;
          } else {
            const endT = allSegs[allSegs.length - 1]?.endTime ?? totalDur;
            targetTimeRef.current = endT;
            setCurrentTime(endT);
            stopPlayback();
            return;
          }
        }
        onSyncSegmentRef.current(nextT);
      } else if (nextT >= totalDur) {
        targetTimeRef.current = totalDur;
        setCurrentTime(totalDur);
        stopPlayback();
        return;
      }

      targetTimeRef.current = nextT;
      setCurrentTime(nextT);
      syncVideoElementForTimeline(nextT, true);
      syncAuxiliaryAudio(nextT, true);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, stopPlayback, syncAuxiliaryAudio, syncVideoElementForTimeline]);

  // Apply mute immediately even when paused
  useEffect(() => {
    syncAuxiliaryAudio(targetTimeRef.current, isPlaying);
  }, [isMuted, isPlaying, primarySegment, projectMutedOriginal, syncAuxiliaryAudio]);

  return {
    videoRef,
    targetTimeRef,
    currentTime,
    isPlaying,
    isMuted,
    loopSelected,
    toggleMute: () => setIsMuted((prev) => !prev),
    toggleLoopSelected: () => setLoopSelected((prev) => !prev),
    seekMainVideo,
    handleScrubStart,
    handleScrubMove,
    handleScrubEnd,
    handleJumpToTime,
    togglePlay,
    stepPlayhead,
  };
}
