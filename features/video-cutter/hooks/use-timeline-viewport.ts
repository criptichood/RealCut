'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  MAX_TIMELINE_ZOOM,
  MIN_TIMELINE_ZOOM,
} from '../components/timeline-toolbox';

interface ZoomAnchor {
  timeRatio: number;
  cursorOffsetX: number;
}

const PAN_DRAG_THRESHOLD_PX = 5;

/**
 * Manages NLE-style timeline viewport interactions:
 * - Mouse wheel directly zooms in/out anchored at the cursor's exact position
 * - Horizontal wheel / Shift+Wheel smoothly pans left/right
 * - Click-and-drag (when zoomed > 1x, middle-click, or Pan tool) pans without scrollbars
 */
export function useTimelineViewport(params: {
  zoomLevel: number;
  duration: number;
  currentTime: number;
  panToolActive: boolean;
  onChangeZoom: (nextZoom: number) => void;
}) {
  const { zoomLevel, duration, currentTime, panToolActive, onChangeZoom } =
    params;

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null);
  const prevZoomRef = useRef<number>(zoomLevel);
  const zoomLevelRef = useRef<number>(zoomLevel);
  const didPanRef = useRef<boolean>(false);
  const [isPanning, setIsPanning] = useState(false);

  useEffect(() => {
    zoomLevelRef.current = zoomLevel;
  }, [zoomLevel]);

  // Apply scroll anchor immediately after React commits the new scaled track width
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || prevZoomRef.current === zoomLevel) return;
    prevZoomRef.current = zoomLevel;

    const totalWidth = container.clientWidth * zoomLevel;
    const anchor = zoomAnchorRef.current;
    zoomAnchorRef.current = null;

    if (anchor) {
      container.scrollLeft = Math.max(
        0,
        anchor.timeRatio * totalWidth - anchor.cursorOffsetX,
      );
    } else if (duration > 0) {
      const playheadX = (currentTime / duration) * totalWidth;
      container.scrollLeft = Math.max(0, playheadX - container.clientWidth / 2);
    }
  }, [currentTime, duration, zoomLevel]);

  // Native non-passive wheel listener so hovering & scrolling over timeline never scrolls page
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const onWheel = (event: WheelEvent) => {
      const hasHorizontalIntent =
        event.shiftKey ||
        (Math.abs(event.deltaX) > Math.abs(event.deltaY) &&
          Math.abs(event.deltaX) > 2);

      if (hasHorizontalIntent) {
        if (zoomLevelRef.current <= MIN_TIMELINE_ZOOM) return;
        event.preventDefault();
        const delta =
          Math.abs(event.deltaX) > Math.abs(event.deltaY)
            ? event.deltaX
            : event.deltaY;
        container.scrollLeft += delta;
        return;
      }

      if (Math.abs(event.deltaY) < 1) return;
      event.preventDefault();

      const oldZoom = zoomLevelRef.current;
      const zoomFactor = event.deltaY < 0 ? 1.18 : 1 / 1.18;
      const rawNext = oldZoom * zoomFactor;
      const nextZoom = Math.min(
        MAX_TIMELINE_ZOOM,
        Math.max(MIN_TIMELINE_ZOOM, Math.round(rawNext * 20) / 20),
      );
      if (nextZoom === oldZoom) return;

      const rect = container.getBoundingClientRect();
      const cursorOffsetX = Math.min(
        rect.width,
        Math.max(0, event.clientX - rect.left),
      );
      const oldTotalWidth = Math.max(1, container.clientWidth * oldZoom);
      const timeRatio = Math.min(
        1,
        Math.max(0, (container.scrollLeft + cursorOffsetX) / oldTotalWidth),
      );

      zoomAnchorRef.current = { timeRatio, cursorOffsetX };
      onChangeZoom(nextZoom);
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, [onChangeZoom]);

  const handleTrackPanPointerDown = useCallback(
    (event: React.PointerEvent) => {
      const container = scrollContainerRef.current;
      if (!container) return;

      const isMiddleClick = event.button === 1;
      const isLeftClick = event.button === 0;
      const canPanNow =
        isMiddleClick ||
        (isLeftClick && (panToolActive || zoomLevelRef.current > MIN_TIMELINE_ZOOM));

      if (!canPanNow) return;
      if (isMiddleClick) {
        event.preventDefault();
      }

      const startX = event.clientX;
      const startScrollLeft = container.scrollLeft;
      let startedDrag = isMiddleClick || panToolActive;
      didPanRef.current = false;

      if (startedDrag) {
        setIsPanning(true);
      }

      const onMove = (moveEvent: PointerEvent) => {
        const dx = moveEvent.clientX - startX;
        if (!startedDrag && Math.abs(dx) >= PAN_DRAG_THRESHOLD_PX) {
          startedDrag = true;
          setIsPanning(true);
        }
        if (!startedDrag) return;

        didPanRef.current = true;
        moveEvent.preventDefault();
        container.scrollLeft = startScrollLeft - dx;
      };

      const onUp = () => {
        setIsPanning(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (didPanRef.current) {
          window.setTimeout(() => {
            didPanRef.current = false;
          }, 0);
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [panToolActive],
  );

  return {
    scrollContainerRef,
    isPanning,
    didPanRef,
    handleTrackPanPointerDown,
  };
}
