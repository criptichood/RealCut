'use client';

import { useEffect } from 'react';

export function useEditorShortcuts(params: {
  targetTimeRef: React.RefObject<number>;
  canDeleteSelection: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onTogglePlay: () => void;
  onStepPlayhead: (delta: number) => void;
  onSplitAtPlayhead: (time: number) => void;
  onToggleMarker: (time: number) => void;
  onDeleteSelected: () => void;
}) {
  const {
    targetTimeRef,
    canDeleteSelection,
    onUndo,
    onRedo,
    onTogglePlay,
    onStepPlayhead,
    onSplitAtPlayhead,
    onToggleMarker,
    onDeleteSelected,
  } = params;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) onRedo();
        else onUndo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        onRedo();
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        onTogglePlay();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onStepPlayhead(-0.1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        onStepPlayhead(0.1);
      } else if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        onSplitAtPlayhead(targetTimeRef.current);
      } else if (event.key.toLowerCase() === 'm') {
        event.preventDefault();
        onToggleMarker(targetTimeRef.current);
      } else if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        canDeleteSelection
      ) {
        event.preventDefault();
        onDeleteSelected();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    canDeleteSelection,
    onDeleteSelected,
    onRedo,
    onSplitAtPlayhead,
    onStepPlayhead,
    onToggleMarker,
    onTogglePlay,
    onUndo,
    targetTimeRef,
  ]);
}
