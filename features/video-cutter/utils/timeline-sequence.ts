import type {
  StagedImageItem,
  TimelineSegment,
} from '../types/cutter.types';
import {
  createId,
  MIN_SEGMENT_DURATION,
  roundTime,
} from './timecode';

export const MAX_IMAGE_SEGMENT_DURATION = 120;
export const DEFAULT_IMAGE_SLIDE_DURATION = 5;

export function isImageSegment(segment: TimelineSegment | null | undefined): boolean {
  return Boolean(segment && segment.mediaType === 'image' && segment.imageDataUrl);
}

export function getSegmentSourceRange(segment: TimelineSegment): {
  sourceStart: number;
  sourceEnd: number;
} {
  const sourceStart =
    typeof segment.sourceStartTime === 'number'
      ? segment.sourceStartTime
      : segment.startTime;
  const sourceEnd =
    typeof segment.sourceEndTime === 'number'
      ? segment.sourceEndTime
      : segment.endTime;
  return { sourceStart, sourceEnd };
}

/**
 * Returns true if any segment is an image slide or has been reordered away from
 * its original linear source video timestamp.
 */
export function hasNonLinearOrImageSegments(segments: TimelineSegment[]): boolean {
  return segments.some((seg) => {
    if (isImageSegment(seg)) return true;
    const { sourceStart, sourceEnd } = getSegmentSourceRange(seg);
    return (
      Math.abs(sourceStart - seg.startTime) > 0.04 ||
      Math.abs(sourceEnd - seg.endTime) > 0.04
    );
  });
}

/**
 * Computes total sequence duration from segment endpoints.
 */
export function computeSequenceDuration(
  segments: TimelineSegment[],
  fallbackDuration = 0,
): number {
  if (segments.length === 0) return Math.max(0.5, roundTime(fallbackDuration));
  const maxEnd = segments.reduce((max, seg) => Math.max(max, seg.endTime), 0);
  return Math.max(0.5, roundTime(maxEnd));
}

/**
 * Adds comfortable trailing free space past the end of the last clip so users
 * can pan past the tail and stretch image slides effortlessly.
 */
export function computeTimelineRulerSpan(contentDuration: number): number {
  const safeDuration = Math.max(1, contentDuration);
  const extraTail = Math.max(4, Math.min(20, roundTime(safeDuration * 0.18)));
  return roundTime(safeDuration + extraTail);
}

/**
 * Snapshots source video timestamps on video clips (if not already stored) and
 * repacks all segments back-to-back starting at 00:00.00.
 */
export function repackSegmentsSequentially(
  segments: TimelineSegment[],
): { segments: TimelineSegment[]; duration: number } {
  let cursor = 0;
  const packed: TimelineSegment[] = segments.map((seg) => {
    const segLen = Math.max(MIN_SEGMENT_DURATION, roundTime(seg.endTime - seg.startTime));
    const startTime = roundTime(cursor);
    const endTime = roundTime(cursor + segLen);
    cursor = endTime;

    if (isImageSegment(seg)) {
      return {
        ...seg,
        startTime,
        endTime,
      };
    }

    const { sourceStart, sourceEnd } = getSegmentSourceRange(seg);
    return {
      ...seg,
      mediaType: 'video',
      sourceStartTime: sourceStart,
      sourceEndTime: sourceEnd,
      startTime,
      endTime,
    };
  });

  return {
    segments: packed,
    duration: Math.max(0.5, roundTime(cursor)),
  };
}

/**
 * Reorders a segment from `fromIndex` to `toIndex` while preserving each video
 * clip's exact original footage window and repacking timeline coordinates cleanly.
 */
export function reorderTimelineSegments(
  segments: TimelineSegment[],
  fromIndex: number,
  toIndex: number,
): { segments: TimelineSegment[]; duration: number } | null {
  if (
    fromIndex < 0 ||
    fromIndex >= segments.length ||
    toIndex < 0 ||
    toIndex >= segments.length ||
    fromIndex === toIndex
  ) {
    return null;
  }

  const next = [...segments];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return repackSegmentsSequentially(next);
}

/**
 * Builds initial timeline segments for a new image-only slideshow project.
 */
export function buildImageProjectSegments(
  images: StagedImageItem[],
  slideDurationSeconds: number,
): { segments: TimelineSegment[]; duration: number } {
  const safeDuration = Math.min(
    MAX_IMAGE_SEGMENT_DURATION,
    Math.max(MIN_SEGMENT_DURATION, roundTime(slideDurationSeconds)),
  );
  let cursor = 0;
  const segments: TimelineSegment[] = images.map((img, index) => {
    const startTime = roundTime(cursor);
    const endTime = roundTime(cursor + safeDuration);
    cursor = endTime;
    return {
      id: createId('seg'),
      title: img.name || `Slide ${String(index + 1).padStart(2, '0')}`,
      startTime,
      endTime,
      enabled: true,
      mediaType: 'image',
      imageDataUrl: img.dataUrl,
      muteOriginalAudio: true,
    };
  });

  return {
    segments,
    duration: Math.max(0.5, roundTime(cursor)),
  };
}

/**
 * Inserts one or more image slide segments at `insertIndex` (between existing shots
 * or at the end of the sequence) and ripples all following shots forward cleanly.
 */
export function insertImageSegmentsAt(
  segments: TimelineSegment[],
  insertIndex: number,
  images: StagedImageItem[],
  slideDurationSeconds = DEFAULT_IMAGE_SLIDE_DURATION,
): { segments: TimelineSegment[]; duration: number; insertedIds: string[] } {
  const safeDuration = Math.min(
    MAX_IMAGE_SEGMENT_DURATION,
    Math.max(MIN_SEGMENT_DURATION, roundTime(slideDurationSeconds)),
  );
  const clampedIndex = Math.max(0, Math.min(segments.length, insertIndex));

  const newSegments: TimelineSegment[] = images.map((img, idx) => ({
    id: createId('seg'),
    title: img.name || `Slide ${String(segments.length + idx + 1).padStart(2, '0')}`,
    startTime: 0,
    endTime: safeDuration,
    enabled: true,
    mediaType: 'image',
    imageDataUrl: img.dataUrl,
    muteOriginalAudio: true,
  }));

  const combined = [...segments];
  combined.splice(clampedIndex, 0, ...newSegments);
  const packed = repackSegmentsSequentially(combined);

  return {
    segments: packed.segments,
    duration: packed.duration,
    insertedIds: newSegments.map((s) => s.id),
  };
}

/**
 * Extends or shortens an image segment's duration freely (0.5s to 120s),
 * automatically rippling all subsequent clips forward/backward and expanding total duration.
 */
export function resizeImageSegmentDuration(
  segments: TimelineSegment[],
  segmentIndex: number,
  nextDurationSeconds: number,
): { segments: TimelineSegment[]; duration: number } | null {
  const target = segments[segmentIndex];
  if (!target || !isImageSegment(target)) return null;

  const clampedDuration = roundTime(
    Math.min(
      MAX_IMAGE_SEGMENT_DURATION,
      Math.max(MIN_SEGMENT_DURATION, nextDurationSeconds),
    ),
  );
  const currentDuration = roundTime(target.endTime - target.startTime);
  if (Math.abs(clampedDuration - currentDuration) < 0.01) return null;

  const delta = roundTime(clampedDuration - currentDuration);
  const updated = segments.map((seg, idx) => {
    if (idx < segmentIndex) {
      if (!isImageSegment(seg) && typeof seg.sourceStartTime !== 'number') {
        return {
          ...seg,
          mediaType: 'video' as const,
          sourceStartTime: seg.startTime,
          sourceEndTime: seg.endTime,
        };
      }
      return seg;
    }

    if (idx === segmentIndex) {
      return {
        ...seg,
        endTime: roundTime(seg.startTime + clampedDuration),
      };
    }

    const { sourceStart, sourceEnd } = getSegmentSourceRange(seg);
    return {
      ...seg,
      ...(isImageSegment(seg)
        ? {}
        : {
            mediaType: 'video' as const,
            sourceStartTime: sourceStart,
            sourceEndTime: sourceEnd,
          }),
      startTime: roundTime(seg.startTime + delta),
      endTime: roundTime(seg.endTime + delta),
    };
  });

  return {
    segments: updated,
    duration: computeSequenceDuration(updated),
  };
}

/**
 * Maps a timeline timestamp inside a video segment to its exact timestamp inside
 * the original source video file (handles reordered and shifted cuts cleanly).
 */
export function timelineTimeToSourceVideoTime(
  segment: TimelineSegment,
  timelineTime: number,
): number {
  const { sourceStart, sourceEnd } = getSegmentSourceRange(segment);
  const offset = Math.max(0, timelineTime - segment.startTime);
  return Math.min(sourceEnd, sourceStart + offset);
}
