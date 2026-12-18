'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBlobUrl } from '../hooks/use-blob-url';
import { formatShortDuration } from '../utils/timecode';

export interface VoiceoverRecorderProps {
  clipTitle: string;
  clipDuration: number;
  onSaveRecording: (blob: Blob) => Promise<void>;
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? '';
}

export function VoiceoverRecorder({
  clipTitle,
  clipDuration,
  onSaveRecording,
}: VoiceoverRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [draftBlob, setDraftBlob] = useState<Blob | null>(null);
  const [isPlayingDraft, setIsPlayingDraft] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const startTsRef = useRef<number>(0);
  const draftAudioRef = useRef<HTMLAudioElement | null>(null);

  const draftUrl = useBlobUrl(draftBlob);

  const cleanupCapture = useCallback(() => {
    window.cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close().catch(() => undefined);
    }
    audioCtxRef.current = null;
    setLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      cleanupCapture();
    };
  }, [cleanupCapture]);

  const startRecording = async () => {
    setMicError(null);
    setDraftBlob(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        if (chunks.length > 0) {
          setDraftBlob(new Blob(chunks, { type: finalMime }));
        }
        setIsRecording(false);
        cleanupCapture();
      };

      // Live volume meter via Web Audio AnalyserNode
      const AudioContextCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioContextCtor) {
        const ctx = new AudioContextCtor();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i += 1) {
            peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
          }
          setLevel(Math.min(1, peak * 2.4));
          setElapsedSeconds((performance.now() - startTsRef.current) / 1000);
          rafRef.current = window.requestAnimationFrame(tick);
        };
        startTsRef.current = performance.now();
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        startTsRef.current = performance.now();
      }

      recorderRef.current = recorder;
      recorder.start(100);
      setElapsedSeconds(0);
      setIsRecording(true);
    } catch (err) {
      cleanupCapture();
      setMicError(
        err instanceof Error
          ? err.message
          : 'Microphone access was denied. Allow mic access to record.',
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleSave = async () => {
    if (!draftBlob) return;
    setIsSaving(true);
    try {
      await onSaveRecording(draftBlob);
      setDraftBlob(null);
      setElapsedSeconds(0);
    } finally {
      setIsSaving(false);
    }
  };

  const progressPct =
    clipDuration > 0 ? Math.min(100, (elapsedSeconds / clipDuration) * 100) : 0;
  const isOverClip = elapsedSeconds > clipDuration + 0.15;

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-[#151922] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#E6EBF5]">
          Microphone · {clipTitle}
        </span>
        <span
          className={`font-mono text-xs tabular-nums ${
            isOverClip ? 'text-amber-300' : 'text-[#A8B0C2]'
          }`}
        >
          {formatShortDuration(elapsedSeconds)} / {formatShortDuration(clipDuration)}
        </span>
      </div>

      {/* Progress & Live Input Meter */}
      <div className="space-y-1.5">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
          <div
            style={{ width: `${progressPct}%` }}
            className={`h-full transition-all ${
              isOverClip
                ? 'bg-amber-400'
                : isRecording
                  ? 'bg-red-400'
                  : 'bg-teal-400'
            }`}
          />
        </div>

        {isRecording && (
          <div className="flex h-4 items-end gap-1" aria-hidden="true">
            {Array.from({ length: 16 }).map((_, idx) => {
              const barThreshold = (idx + 1) / 16;
              const active = level >= barThreshold * 0.85;
              return (
                <span
                  key={idx}
                  className={`h-full flex-1 rounded-sm transition-colors ${
                    active
                      ? idx > 12
                        ? 'bg-amber-400'
                        : 'bg-teal-400'
                      : 'bg-white/10'
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>

      {micError && (
        <div className="flex items-start gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
          <span>{micError}</span>
        </div>
      )}

      {!draftBlob ? (
        <Button
          variant={isRecording ? 'danger' : 'primary'}
          size="sm"
          onClick={isRecording ? stopRecording : () => void startRecording()}
          className="w-full"
        >
          {isRecording ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              Stop Recording
            </>
          ) : (
            <>
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              Start Mic Recording
            </>
          )}
        </Button>
      ) : (
        <div className="space-y-2">
          {draftUrl && (
            <audio
              ref={draftAudioRef}
              src={draftUrl}
              onPlay={() => setIsPlayingDraft(true)}
              onPause={() => setIsPlayingDraft(false)}
              onEnded={() => setIsPlayingDraft(false)}
            />
          )}

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              className="flex-1"
              onClick={() => {
                const audio = draftAudioRef.current;
                if (!audio) return;
                if (audio.paused) {
                  audio.currentTime = 0;
                  audio.play().catch(() => undefined);
                } else {
                  audio.pause();
                }
              }}
            >
              {isPlayingDraft ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  Pause Take
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  Listen Take
                </>
              )}
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraftBlob(null);
                setElapsedSeconds(0);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retake
            </Button>
          </div>

          <Button
            variant="primary"
            size="sm"
            disabled={isSaving}
            onClick={() => void handleSave()}
            className="w-full"
          >
            <Check className="h-3.5 w-3.5" />
            {isSaving ? 'Saving…' : 'Use This Recording'}
          </Button>
        </div>
      )}
    </div>
  );
}
