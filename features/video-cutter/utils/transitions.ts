import type {
  SegmentTransition,
  SegmentTransitionType,
  TimelineSegment,
} from '../types/cutter.types';

export interface TransitionOptionMeta {
  type: SegmentTransitionType;
  label: string;
  shortLabel: string;
  description: string;
}

export const DEFAULT_TRANSITION_DURATION = 0.5;
export const TRANSITION_DURATION_PRESETS = [0.3, 0.5, 0.8, 1.0] as const;

export const TRANSITION_OPTIONS: readonly TransitionOptionMeta[] = [
  {
    type: 'none',
    label: 'None (Smooth Cut)',
    shortLabel: 'Cut',
    description: 'Seamless straight cut with zero fade or blinking.',
  },
  {
    type: 'crossfade',
    label: 'Crossfade',
    shortLabel: 'Fade',
    description: 'Smooth dissolve directly from one clip into the next.',
  },
  {
    type: 'fade-black',
    label: 'Dip to Black',
    shortLabel: 'Black',
    description: 'Clean fade briefly through black between scenes.',
  },
  {
    type: 'slide-left',
    label: 'Slide Left',
    shortLabel: 'Slide',
    description: 'Next clip pushes in horizontally from the right.',
  },
  {
    type: 'slide-up',
    label: 'Slide Up',
    shortLabel: 'Up',
    description: 'Next clip rises smoothly from the bottom edge.',
  },
  {
    type: 'wipe-left',
    label: 'Wipe Left',
    shortLabel: 'Wipe',
    description: 'Sharp directional reveal across the frame.',
  },
  {
    type: 'zoom-in',
    label: 'Zoom Dissolve',
    shortLabel: 'Zoom',
    description: 'Subtle forward punch-in dissolve between shots.',
  },
] as const;

export function getTransitionMeta(
  type?: SegmentTransitionType,
): TransitionOptionMeta {
  return (
    TRANSITION_OPTIONS.find((opt) => opt.type === (type ?? 'none')) ??
    TRANSITION_OPTIONS[0]
  );
}

export function normalizeTransition(
  transition?: SegmentTransition | null,
): SegmentTransition {
  if (!transition || transition.type === 'none') {
    return { type: 'none', duration: 0 };
  }
  const clamped = Math.min(1.5, Math.max(0.2, Number(transition.duration) || DEFAULT_TRANSITION_DURATION));
  return {
    type: transition.type,
    duration: Math.round(clamped * 100) / 100,
  };
}

export function getEffectiveTransitionDuration(
  outgoing: TimelineSegment,
  incoming: TimelineSegment | null,
): number {
  const norm = normalizeTransition(outgoing.transitionOut);
  if (norm.type === 'none' || !incoming) return 0;
  const outDur = Math.max(0.25, outgoing.endTime - outgoing.startTime);
  const inDur = Math.max(0.25, incoming.endTime - incoming.startTime);
  return Math.min(norm.duration, outDur * 0.45, inDur * 0.45);
}

export function countActiveTransitions(segments: TimelineSegment[]): number {
  let count = 0;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const tr = normalizeTransition(segments[i].transitionOut);
    if (tr.type !== 'none') count += 1;
  }
  return count;
}

export interface LiveTransitionPreview {
  type: SegmentTransitionType;
  progress: number; // 0 -> 1 across the boundary
  outgoingSegment: TimelineSegment;
  incomingSegment: TimelineSegment;
}

/**
 * Checks whether the current virtual playhead sits inside an active transition
 * window centered on the boundary between two consecutive segments.
 */
export function computeLiveTransitionPreview(
  segments: TimelineSegment[],
  currentTime: number,
): LiveTransitionPreview | null {
  for (let i = 0; i < segments.length - 1; i += 1) {
    const outgoing = segments[i];
    const incoming = segments[i + 1];
    const tr = normalizeTransition(outgoing.transitionOut);
    if (tr.type === 'none') continue;
    const dur = getEffectiveTransitionDuration(outgoing, incoming);
    if (dur <= 0.05) continue;

    const boundary = outgoing.endTime;
    const half = dur / 2;
    if (currentTime >= boundary - half && currentTime <= boundary + half) {
      const progress = Math.min(1, Math.max(0, (currentTime - (boundary - half)) / dur));
      return {
        type: tr.type,
        progress,
        outgoingSegment: outgoing,
        incomingSegment: incoming,
      };
    }
  }
  return null;
}
