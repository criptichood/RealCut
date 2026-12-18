'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  deleteClipFromFolder,
  deleteFolder,
  listClipsByFolder,
  renameFolder,
  updateClipInFolder,
} from '../services/indexed-db';
import { trimSingleClip } from '../services/video-cutter';
import type { CutClip, CutFolder } from '../types/cutter.types';

export function useFolderLibrary(
  refreshMetadataLists: () => Promise<{ nextFolders: CutFolder[] }>,
) {
  const [folders, setFolders] = useState<CutFolder[]>([]);
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeClips, setActiveClips] = useState<CutClip[]>([]);

  useEffect(() => {
    let cancelled = false;
    if (!activeFolderId) {
      return;
    }

    listClipsByFolder(activeFolderId)
      .then((clips) => {
        if (!cancelled) setActiveClips(clips);
      })
      .catch(() => {
        if (!cancelled) setActiveClips([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeFolderId]);

  const selectFolder = useCallback((folderId: string | null) => {
    setActiveFolderId(folderId);
    if (!folderId) {
      setActiveClips([]);
    }
  }, []);

  const saveTrimmedClip = useCallback(
    async (
      clip: CutClip,
      trimStart: number,
      trimEnd: number,
      nextTitle: string,
      onProgress?: (percent: number) => void,
    ) => {
      const rendered = await trimSingleClip({
        sourceBlob: clip.videoBlob,
        trimStart,
        trimEnd,
        onProgress,
      });

      const updated: CutClip = {
        ...clip,
        title: nextTitle.trim() || clip.title,
        startTime: clip.startTime + trimStart,
        endTime: clip.startTime + trimEnd,
        duration: rendered.duration,
        size: rendered.blob.size,
        mimeType: rendered.mimeType,
        width: rendered.width,
        height: rendered.height,
        thumbnailDataUrl: rendered.thumbnailDataUrl,
        videoBlob: rendered.blob,
      };

      await updateClipInFolder(updated);
      await refreshMetadataLists();
      const refreshedClips = await listClipsByFolder(clip.folderId);
      setActiveClips(refreshedClips);
    },
    [refreshMetadataLists],
  );

  const removeClip = useCallback(
    async (clip: CutClip) => {
      await deleteClipFromFolder(clip.id, clip.folderId);
      await refreshMetadataLists();
      const refreshedClips = await listClipsByFolder(clip.folderId);
      setActiveClips(refreshedClips);
    },
    [refreshMetadataLists],
  );

  const removeFolder = useCallback(
    async (folderId: string) => {
      await deleteFolder(folderId);
      const { nextFolders } = await refreshMetadataLists();
      if (activeFolderId === folderId) {
        selectFolder(nextFolders[0]?.id ?? null);
      }
    },
    [activeFolderId, refreshMetadataLists, selectFolder],
  );

  const updateFolderName = useCallback(
    async (folderId: string, name: string) => {
      await renameFolder(folderId, name);
      await refreshMetadataLists();
    },
    [refreshMetadataLists],
  );

  return {
    folders,
    setFolders,
    activeFolderId,
    setActiveFolderId: selectFolder,
    activeClips,
    setActiveClips,
    saveTrimmedClip,
    removeClip,
    removeFolder,
    updateFolderName,
  };
}
