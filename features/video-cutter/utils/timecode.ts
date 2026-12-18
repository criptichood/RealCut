import type { DeletedGap, TimelineSegment } from '../types/cutter.types';

export const MIN_SEGMENT_DURATION = 0.5;
export const DEFAULT_INTERVAL_SECONDS = 5;
const TOUCH_EPSILON = 0.05;

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.00';
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const hundredths = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

export function formatShortDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0.0s';
  if (seconds < 60) {
    return `${seconds.toFixed(1)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = (seconds % 60).toFixed(1).padStart(4, '0');
  return `${mins}m ${rem}s`;
}

export function formatPresetLabel(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = seconds / 60;
  return Number.isInteger(mins) ? `${mins}m` : `${mins.toFixed(1)}m`;
}

/**
 * Suggests sensible split duration presets scaled to the uploaded video's length.
 */
export function getSmartIntervalPresets(durationSeconds: number): number[] {
  if (durationSeconds <= 90) {
    return [3, 5, 8, 10, 15].filter((s) => s < durationSeconds * 0.95 || s === 5);
  }
  if (durationSeconds <= 600) {
    return [5, 10, 30, 60, 120].filter((s) => s < durationSeconds);
  }
  return [5, 30, 60, 180, 300, 600].filter((s) => s < durationSeconds);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  return `${value >= 100 || exponent === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exponent]}`;
}

export function formatDateCompact(timestamp: number): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

export function roundTime(value: number): number {
  return Math.round(value * 100) / 100;
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function areSegmentsTouching(
  left: TimelineSegment,
  right: TimelineSegment,
): boolean {
  return Math.abs(left.endTime - right.startTime) <= TOUCH_EPSILON;
}

/**
 * Computes removed/deleted time spans on the timeline where no segment exists.
 */
export function computeDeletedGaps(
  segments: TimelineSegment[],
  duration: number,
): DeletedGap[] {
  if (duration <= 0 || segments.length === 0) return [];
  const sorted = [...segments].sort((a, b) => a.startTime - b.startTime);
  const gaps: DeletedGap[] = [];

  if (sorted[0].startTime > TOUCH_EPSILON) {
    gaps.push({ startTime: 0, endTime: sorted[0].startTime });
  }
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (sorted[i + 1].startTime - sorted[i].endTime > TOUCH_EPSILON) {
      gaps.push({
        startTime: sorted[i].endTime,
        endTime: sorted[i + 1].startTime,
      });
    }
  }
  const lastEnd = sorted[sorted.length - 1].endTime;
  if (duration - lastEnd > TOUCH_EPSILON) {
    gaps.push({ startTime: lastEnd, endTime: duration });
  }
  return gaps;
}

export function buildIntervalSegments(
  duration: number,
  intervalSeconds: number,
): TimelineSegment[] {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const safeInterval = Math.max(MIN_SEGMENT_DURATION, intervalSeconds);
  const segments: TimelineSegment[] = [];

  let cursor = 0;
  let index = 1;

  while (cursor < duration - 0.05) {
    const rawEnd = Math.min(duration, cursor + safeInterval);
    const remaining = duration - rawEnd;
    const endTime =
      remaining > 0 && remaining < MIN_SEGMENT_DURATION ? duration : rawEnd;

    segments.push({
      id: createId('seg'),
      title: `Clip ${String(index).padStart(2, '0')}`,
      startTime: roundTime(cursor),
      endTime: roundTime(endTime),
      enabled: true,
    });

    cursor = endTime;
    index += 1;
  }

  return segments;
}

export function splitSegmentAtTime(
  segments: TimelineSegment[],
  time: number,
): TimelineSegment[] {
  const targetIndex = segments.findIndex(
    (seg) =>
      time >= seg.startTime + MIN_SEGMENT_DURATION &&
      time <= seg.endTime - MIN_SEGMENT_DURATION,
  );
  if (targetIndex === -1) return segments;

  const target = segments[targetIndex];
  const splitPoint = roundTime(time);
  const offset = roundTime(splitPoint - target.startTime);

  const isImg = target.mediaType === 'image' && Boolean(target.imageDataUrl);
  const srcStart =
    typeof target.sourceStartTime === 'number'
      ? target.sourceStartTime
      : target.startTime;
  const srcEnd =
    typeof target.sourceEndTime === 'number'
      ? target.sourceEndTime
      : target.endTime;
  const srcSplit = roundTime(Math.min(srcEnd, srcStart + offset));

  const left: TimelineSegment = {
    ...target,
    endTime: splitPoint,
    ...(isImg ? {} : { sourceStartTime: srcStart, sourceEndTime: srcSplit }),
  };
  const right: TimelineSegment = {
    id: createId('seg'),
    title: isImg
      ? `${target.title} (2)`
      : `Clip ${String(segments.length + 1).padStart(2, '0')}`,
    startTime: splitPoint,
    endTime: target.endTime,
    enabled: target.enabled,
    mediaType: target.mediaType,
    imageDataUrl: target.imageDataUrl,
    ...(isImg ? {} : { sourceStartTime: srcSplit, sourceEndTime: srcEnd }),
    muteOriginalAudio: target.muteOriginalAudio,
  };

  const next = [...segments];
  next.splice(targetIndex, 1, left, right);
  return renumberDefaultTitles(next);
}

/**
 * Permanently removes selected segment(s) from the active sequence while keeping
 * at least one clip in the project (undoable via history).
 */
export function deleteSegmentsByIds(
  segments: TimelineSegment[],
  idsToDelete: string[],
): { segments: TimelineSegment[]; nextFocusId: string | null } | null {
  if (idsToDelete.length === 0 || segments.length <= 1) return null;
  const deleteSet = new Set(idsToDelete);
  const remaining = segments.filter((seg) => !deleteSet.has(seg.id));
  if (remaining.length === 0 || remaining.length === segments.length) {
    return null;
  }

  const firstDeletedIdx = segments.findIndex((seg) => deleteSet.has(seg.id));
  const renumbered = renumberDefaultTitles(remaining);
  const focusIdx = Math.min(firstDeletedIdx, renumbered.length - 1);
  return {
    segments: renumbered,
    nextFocusId: renumbered[Math.max(0, focusIdx)]?.id ?? null,
  };
}

export function mergeAdjacentSegments(
  segments: TimelineSegment[],
  firstIndex: number,
): TimelineSegment[] {
  if (firstIndex < 0 || firstIndex >= segments.length - 1) return segments;
  const first = segments[firstIndex];
  const second = segments[firstIndex + 1];

  const combinedScript = [first.voiceoverScript, second.voiceoverScript]
    .map((s) => s?.trim())
    .filter(Boolean)
    .join(' ');

  const merged: TimelineSegment = {
    ...first,
    endTime: second.endTime,
    voiceoverScript: combinedScript || first.voiceoverScript,
  };

  const next = [...segments];
  next.splice(firstIndex, 2, merged);
  return renumberDefaultTitles(next);
}

/**
 * Checks whether a set of selected segment IDs contains 2+ contiguous segments.
 */
export function getContiguousSelectionIndices(
  segments: TimelineSegment[],
  selectedIds: string[],
): number[] | null {
  if (selectedIds.length < 2) return null;
  const idSet = new Set(selectedIds);
  const indices: number[] = [];

  segments.forEach((seg, idx) => {
    if (idSet.has(seg.id)) indices.push(idx);
  });

  if (indices.length < 2) return null;
  for (let i = 1; i < indices.length; i += 1) {
    if (indices[i] !== indices[i - 1] + 1) {
      return null;
    }
  }
  return indices;
}

/**
 * Merges a contiguous range of 2+ selected segments into a single combined clip.
 */
export function mergeSelectedSegments(
  segments: TimelineSegment[],
  selectedIds: string[],
): { segments: TimelineSegment[]; mergedId: string } | null {
  const indices = getContiguousSelectionIndices(segments, selectedIds);
  if (!indices) return null;

  const startIdx = indices[0];
  const endIdx = indices[indices.length - 1];
  const first = segments[startIdx];
  const last = segments[endIdx];

  const combinedScript = indices
    .map((idx) => segments[idx].voiceoverScript?.trim())
    .filter(Boolean)
    .join(' ');

  const merged: TimelineSegment = {
    ...first,
    endTime: last.endTime,
    enabled: indices.some((idx) => segments[idx].enabled),
    voiceoverScript: combinedScript || first.voiceoverScript,
  };

  const next = [...segments];
  next.splice(startIdx, endIdx - startIdx + 1, merged);
  return {
    segments: renumberDefaultTitles(next),
    mergedId: merged.id,
  };
}

/**
 * Moves a shared cut boundary between two touching segments, or adjusts the end
 * edge of the left segment into an adjacent deleted gap.
 */
export function moveCutBoundary(
  segments: TimelineSegment[],
  boundaryIndex: number,
  targetTime: number,
): TimelineSegment[] {
  if (boundaryIndex < 0 || boundaryIndex >= segments.length - 1) return segments;
  const left = segments[boundaryIndex];
  const right = segments[boundaryIndex + 1];

  if (!areSegmentsTouching(left, right)) {
    return trimSegmentEdge(
      segments,
      boundaryIndex,
      'end',
      targetTime,
      right.startTime,
    );
  }

  const minAllowed = left.startTime + MIN_SEGMENT_DURATION;
  const maxAllowed = right.endTime - MIN_SEGMENT_DURATION;
  if (minAllowed >= maxAllowed) return segments;

  const clamped = roundTime(
    Math.min(maxAllowed, Math.max(minAllowed, targetTime)),
  );
  const delta = roundTime(clamped - left.endTime);

  const next = [...segments];
  next[boundaryIndex] = {
    ...left,
    endTime: clamped,
    ...(typeof left.sourceEndTime === 'number' && left.mediaType !== 'image'
      ? { sourceEndTime: roundTime(left.sourceEndTime + delta) }
      : {}),
  };
  next[boundaryIndex + 1] = {
    ...right,
    startTime: clamped,
    ...(typeof right.sourceStartTime === 'number' && right.mediaType !== 'image'
      ? { sourceStartTime: roundTime(right.sourceStartTime + delta) }
      : {}),
  };
  return next;
}

/**
 * Independently trims a segment's start or end edge without overlapping neighbors.
 */
export function trimSegmentEdge(
  segments: TimelineSegment[],
  segmentIndex: number,
  edge: 'start' | 'end',
  targetTime: number,
  totalDuration: number,
): TimelineSegment[] {
  const seg = segments[segmentIndex];
  if (!seg) return segments;

  if (edge === 'start') {
    const prevEnd = segmentIndex > 0 ? segments[segmentIndex - 1].endTime : 0;
    const maxStart = seg.endTime - MIN_SEGMENT_DURATION;
    if (prevEnd >= maxStart) return segments;
    const clamped = roundTime(Math.min(maxStart, Math.max(prevEnd, targetTime)));
    const delta = roundTime(clamped - seg.startTime);
    const next = [...segments];
    next[segmentIndex] = {
      ...seg,
      startTime: clamped,
      ...(typeof seg.sourceStartTime === 'number' && seg.mediaType !== 'image'
        ? { sourceStartTime: roundTime(seg.sourceStartTime + delta) }
        : {}),
    };
    return next;
  }

  const nextStart =
    segmentIndex < segments.length - 1
      ? segments[segmentIndex + 1].startTime
      : totalDuration;
  const minEnd = seg.startTime + MIN_SEGMENT_DURATION;
  if (minEnd >= nextStart) return segments;
  const clamped = roundTime(Math.min(nextStart, Math.max(minEnd, targetTime)));
  const delta = roundTime(clamped - seg.endTime);
  const next = [...segments];
  next[segmentIndex] = {
    ...seg,
    endTime: clamped,
    ...(typeof seg.sourceEndTime === 'number' && seg.mediaType !== 'image'
      ? { sourceEndTime: roundTime(seg.sourceEndTime + delta) }
      : {}),
  };
  return next;
}

function renumberDefaultTitles(segments: TimelineSegment[]): TimelineSegment[] {
  return segments.map((seg, idx) => {
    const isDefaultTitle = /^(Shot|Clip) \d+$/.test(seg.title);
    return isDefaultTitle
      ? { ...seg, title: `Clip ${String(idx + 1).padStart(2, '0')}` }
      : seg;
  });
}

export function sanitizeFileName(name: string): string {
  return (
    name
      .trim()
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'clip'
  );
}

export function getExtensionFromMime(mimeType: string): string {
  if (mimeType.includes('mp4')) return 'mp4';
  if (mimeType.includes('quicktime')) return 'mov';
  return 'webm';
}

export function resolveSegmentClickSelection(
  segments: TimelineSegment[],
  selectedIds: string[],
  clickedSegment: TimelineSegment,
  modifiers: { ctrlOrMeta: boolean; shiftKey: boolean },
  multiSelectMode: boolean,
): { nextIds: string[]; shouldSeek: boolean } {
  if (modifiers.shiftKey && selectedIds.length > 0) {
    const anchorIdx = segments.findIndex((s) => s.id === selectedIds[0]);
    const clickedIdx = segments.findIndex((s) => s.id === clickedSegment.id);
    if (anchorIdx !== -1 && clickedIdx !== -1) {
      const [from, to] =
        anchorIdx <= clickedIdx
          ? [anchorIdx, clickedIdx]
          : [clickedIdx, anchorIdx];
      return {
        nextIds: segments.slice(from, to + 1).map((s) => s.id),
        shouldSeek: false,
      };
    }
  }

  if (modifiers.ctrlOrMeta || multiSelectMode) {
    const exists = selectedIds.includes(clickedSegment.id);
    if (exists) {
      const remaining = selectedIds.filter((id) => id !== clickedSegment.id);
      return {
        nextIds: remaining.length > 0 ? remaining : [clickedSegment.id],
        shouldSeek: false,
      };
    }
    return { nextIds: [...selectedIds, clickedSegment.id], shouldSeek: false };
  }

  return { nextIds: [clickedSegment.id], shouldSeek: true };
}

