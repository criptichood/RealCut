import type {
  BackgroundAudioTrack,
  CutClip,
  CutFolder,
  SavedMusicTrack,
  StorageUsageSummary,
  TimelineMarker,
  TimelineSegment,
  VideoProject,
  VideoProjectSummary,
  VoiceoverAsset,
} from '../types/cutter.types';

const DB_NAME = 'cutreel-studio-db';
const DB_VERSION = 3;

const STORES = {
  PROJECTS: 'projects',
  FOLDERS: 'folders',
  CLIPS: 'clips',
  VOICEOVERS: 'voiceovers',
  BACKGROUND_AUDIO: 'backgroundAudio',
  MUSIC_LIBRARY: 'musicLibrary',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
  }

  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains(STORES.PROJECTS)) {
          db.createObjectStore(STORES.PROJECTS, { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains(STORES.FOLDERS)) {
          const folderStore = db.createObjectStore(STORES.FOLDERS, {
            keyPath: 'id',
          });
          folderStore.createIndex('by_projectId', 'projectId', {
            unique: false,
          });
        }

        if (!db.objectStoreNames.contains(STORES.CLIPS)) {
          const clipStore = db.createObjectStore(STORES.CLIPS, {
            keyPath: 'id',
          });
          clipStore.createIndex('by_folderId', 'folderId', { unique: false });
          clipStore.createIndex('by_projectId', 'projectId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.VOICEOVERS)) {
          const voStore = db.createObjectStore(STORES.VOICEOVERS, {
            keyPath: 'segmentId',
          });
          voStore.createIndex('by_projectId', 'projectId', { unique: false });
        }

        if (!db.objectStoreNames.contains(STORES.BACKGROUND_AUDIO)) {
          db.createObjectStore(STORES.BACKGROUND_AUDIO, {
            keyPath: 'projectId',
          });
        }

        if (!db.objectStoreNames.contains(STORES.MUSIC_LIBRARY)) {
          db.createObjectStore(STORES.MUSIC_LIBRARY, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error ?? new Error('Failed to open IndexedDB.'));
      };
    });
  }

  return dbPromise;
}

function wrapRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

function wrapTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () =>
      reject(tx.error ?? new Error('IndexedDB transaction aborted.'));
  });
}

export async function saveProject(project: VideoProject): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.PROJECTS, 'readwrite');
  tx.objectStore(STORES.PROJECTS).put(project);
  await wrapTransaction(tx);
}

export async function getProjectById(id: string): Promise<VideoProject | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.PROJECTS, 'readonly');
  const result = await wrapRequest<VideoProject | undefined>(
    tx.objectStore(STORES.PROJECTS).get(id),
  );
  return result ?? null;
}

export async function listProjectSummaries(): Promise<VideoProjectSummary[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.PROJECTS, 'readonly');
  const all = await wrapRequest<VideoProject[]>(
    tx.objectStore(STORES.PROJECTS).getAll(),
  );

  return all
    .map(({ videoBlob: _blob, ...summary }) => summary)
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function updateProjectSegments(
  projectId: string,
  segments: TimelineSegment[],
  intervalSeconds: number,
  markers?: TimelineMarker[],
  duration?: number,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.PROJECTS, 'readwrite');
  const store = tx.objectStore(STORES.PROJECTS);
  const existing = await wrapRequest<VideoProject | undefined>(
    store.get(projectId),
  );
  if (!existing) return;

  store.put({
    ...existing,
    segments,
    intervalSeconds,
    markers: markers ?? existing.markers ?? [],
    duration:
      typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? duration
        : existing.duration,
    updatedAt: Date.now(),
  });
  await wrapTransaction(tx);
}

export async function updateProjectOriginalMute(
  projectId: string,
  muteOriginalAudio: boolean,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.PROJECTS, 'readwrite');
  const store = tx.objectStore(STORES.PROJECTS);
  const existing = await wrapRequest<VideoProject | undefined>(
    store.get(projectId),
  );
  if (!existing) return;

  store.put({
    ...existing,
    muteOriginalAudio,
    updatedAt: Date.now(),
  });
  await wrapTransaction(tx);
}

export async function deleteProject(projectId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [
      STORES.PROJECTS,
      STORES.FOLDERS,
      STORES.CLIPS,
      STORES.VOICEOVERS,
      STORES.BACKGROUND_AUDIO,
    ],
    'readwrite',
  );

  tx.objectStore(STORES.PROJECTS).delete(projectId);
  tx.objectStore(STORES.BACKGROUND_AUDIO).delete(projectId);

  const folderIndex = tx.objectStore(STORES.FOLDERS).index('by_projectId');
  const folders = await wrapRequest<CutFolder[]>(folderIndex.getAll(projectId));
  for (const folder of folders) {
    tx.objectStore(STORES.FOLDERS).delete(folder.id);
  }

  const clipIndex = tx.objectStore(STORES.CLIPS).index('by_projectId');
  const clips = await wrapRequest<CutClip[]>(clipIndex.getAll(projectId));
  for (const clip of clips) {
    tx.objectStore(STORES.CLIPS).delete(clip.id);
  }

  const voIndex = tx.objectStore(STORES.VOICEOVERS).index('by_projectId');
  const voiceovers = await wrapRequest<VoiceoverAsset[]>(
    voIndex.getAll(projectId),
  );
  for (const vo of voiceovers) {
    tx.objectStore(STORES.VOICEOVERS).delete(vo.segmentId);
  }

  await wrapTransaction(tx);
}

export async function saveVoiceover(asset: VoiceoverAsset): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.VOICEOVERS, 'readwrite');
  tx.objectStore(STORES.VOICEOVERS).put(asset);
  await wrapTransaction(tx);
}

export async function listVoiceoversByProject(
  projectId: string,
): Promise<VoiceoverAsset[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.VOICEOVERS, 'readonly');
  const index = tx.objectStore(STORES.VOICEOVERS).index('by_projectId');
  return wrapRequest<VoiceoverAsset[]>(index.getAll(projectId));
}

export async function deleteVoiceover(segmentId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.VOICEOVERS, 'readwrite');
  tx.objectStore(STORES.VOICEOVERS).delete(segmentId);
  await wrapTransaction(tx);
}

export async function saveBackgroundAudio(
  track: BackgroundAudioTrack,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.BACKGROUND_AUDIO, 'readwrite');
  tx.objectStore(STORES.BACKGROUND_AUDIO).put(track);
  await wrapTransaction(tx);
}

export async function getBackgroundAudio(
  projectId: string,
): Promise<BackgroundAudioTrack | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.BACKGROUND_AUDIO, 'readonly');
  const result = await wrapRequest<BackgroundAudioTrack | undefined>(
    tx.objectStore(STORES.BACKGROUND_AUDIO).get(projectId),
  );
  return result ?? null;
}

export async function deleteBackgroundAudio(projectId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.BACKGROUND_AUDIO, 'readwrite');
  tx.objectStore(STORES.BACKGROUND_AUDIO).delete(projectId);
  await wrapTransaction(tx);
}

export async function saveMusicLibraryTrack(
  track: SavedMusicTrack,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.MUSIC_LIBRARY, 'readwrite');
  tx.objectStore(STORES.MUSIC_LIBRARY).put(track);
  await wrapTransaction(tx);
}

export async function listMusicLibraryTracks(): Promise<SavedMusicTrack[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.MUSIC_LIBRARY, 'readonly');
  const all = await wrapRequest<SavedMusicTrack[]>(
    tx.objectStore(STORES.MUSIC_LIBRARY).getAll(),
  );
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function renameMusicLibraryTrack(
  id: string,
  title: string,
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.MUSIC_LIBRARY, 'readwrite');
  const store = tx.objectStore(STORES.MUSIC_LIBRARY);
  const existing = await wrapRequest<SavedMusicTrack | undefined>(store.get(id));
  if (!existing) return;
  const cleanTitle = title.trim() || existing.title;
  store.put({ ...existing, title: cleanTitle });
  await wrapTransaction(tx);
}

export async function deleteMusicLibraryTrack(id: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.MUSIC_LIBRARY, 'readwrite');
  tx.objectStore(STORES.MUSIC_LIBRARY).delete(id);
  await wrapTransaction(tx);
}

export async function saveFolderWithClips(
  folder: CutFolder,
  clips: CutClip[],
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.FOLDERS, STORES.CLIPS], 'readwrite');
  tx.objectStore(STORES.FOLDERS).put(folder);

  const clipStore = tx.objectStore(STORES.CLIPS);
  for (const clip of clips) {
    clipStore.put(clip);
  }

  await wrapTransaction(tx);
}

export async function listFolders(): Promise<CutFolder[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.FOLDERS, 'readonly');
  const all = await wrapRequest<CutFolder[]>(
    tx.objectStore(STORES.FOLDERS).getAll(),
  );
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function listClipsByFolder(folderId: string): Promise<CutClip[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.CLIPS, 'readonly');
  const index = tx.objectStore(STORES.CLIPS).index('by_folderId');
  const clips = await wrapRequest<CutClip[]>(index.getAll(folderId));
  return clips.sort((a, b) => a.index - b.index);
}

export async function updateClipInFolder(
  updatedClip: CutClip,
): Promise<CutFolder | null> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.FOLDERS, STORES.CLIPS], 'readwrite');
  const clipStore = tx.objectStore(STORES.CLIPS);
  const folderStore = tx.objectStore(STORES.FOLDERS);

  clipStore.put(updatedClip);

  const folderClips = await wrapRequest<CutClip[]>(
    clipStore.index('by_folderId').getAll(updatedClip.folderId),
  );
  const folder = await wrapRequest<CutFolder | undefined>(
    folderStore.get(updatedClip.folderId),
  );

  let nextFolder: CutFolder | null = null;
  if (folder) {
    nextFolder = {
      ...folder,
      clipCount: folderClips.length,
      totalDuration: folderClips.reduce((acc, item) => acc + item.duration, 0),
      totalSize: folderClips.reduce((acc, item) => acc + item.size, 0),
    };
    folderStore.put(nextFolder);
  }

  await wrapTransaction(tx);
  return nextFolder;
}

export async function deleteClipFromFolder(
  clipId: string,
  folderId: string,
): Promise<CutFolder | null> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.FOLDERS, STORES.CLIPS], 'readwrite');
  const clipStore = tx.objectStore(STORES.CLIPS);
  const folderStore = tx.objectStore(STORES.FOLDERS);

  clipStore.delete(clipId);

  const remaining = await wrapRequest<CutClip[]>(
    clipStore.index('by_folderId').getAll(folderId),
  );
  const folder = await wrapRequest<CutFolder | undefined>(
    folderStore.get(folderId),
  );

  let nextFolder: CutFolder | null = null;
  if (folder) {
    nextFolder = {
      ...folder,
      clipCount: remaining.length,
      totalDuration: remaining.reduce((acc, item) => acc + item.duration, 0),
      totalSize: remaining.reduce((acc, item) => acc + item.size, 0),
    };
    folderStore.put(nextFolder);
  }

  await wrapTransaction(tx);
  return nextFolder;
}

export async function deleteFolder(folderId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORES.FOLDERS, STORES.CLIPS], 'readwrite');

  tx.objectStore(STORES.FOLDERS).delete(folderId);
  const clips = await wrapRequest<CutClip[]>(
    tx.objectStore(STORES.CLIPS).index('by_folderId').getAll(folderId),
  );
  for (const clip of clips) {
    tx.objectStore(STORES.CLIPS).delete(clip.id);
  }

  await wrapTransaction(tx);
}

export async function renameFolder(folderId: string, name: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORES.FOLDERS, 'readwrite');
  const store = tx.objectStore(STORES.FOLDERS);
  const folder = await wrapRequest<CutFolder | undefined>(store.get(folderId));
  if (!folder) return;

  store.put({ ...folder, name: name.trim() || folder.name });
  await wrapTransaction(tx);
}

export async function getStorageUsageSummary(): Promise<StorageUsageSummary> {
  const db = await openDatabase();
  const tx = db.transaction(
    [
      STORES.PROJECTS,
      STORES.FOLDERS,
      STORES.CLIPS,
      STORES.VOICEOVERS,
      STORES.BACKGROUND_AUDIO,
      STORES.MUSIC_LIBRARY,
    ],
    'readonly',
  );

  const [projects, folders, clips, voiceovers, bgTracks, musicTracks] =
    await Promise.all([
      wrapRequest<VideoProject[]>(tx.objectStore(STORES.PROJECTS).getAll()),
      wrapRequest<CutFolder[]>(tx.objectStore(STORES.FOLDERS).getAll()),
      wrapRequest<CutClip[]>(tx.objectStore(STORES.CLIPS).getAll()),
      wrapRequest<VoiceoverAsset[]>(tx.objectStore(STORES.VOICEOVERS).getAll()),
      wrapRequest<BackgroundAudioTrack[]>(
        tx.objectStore(STORES.BACKGROUND_AUDIO).getAll(),
      ),
      wrapRequest<SavedMusicTrack[]>(
        tx.objectStore(STORES.MUSIC_LIBRARY).getAll(),
      ),
    ]);

  const projectBytes = projects.reduce((sum, p) => sum + p.size, 0);
  const clipBytes = clips.reduce((sum, c) => sum + c.size, 0);
  const audioBytes =
    voiceovers.reduce((sum, v) => sum + (v.blob?.size ?? 0), 0) +
    bgTracks.reduce((sum, b) => sum + (b.blob?.size ?? 0), 0) +
    musicTracks.reduce((sum, m) => sum + (m.blob?.size ?? m.size ?? 0), 0);

  return {
    projectCount: projects.length,
    folderCount: folders.length,
    clipCount: clips.length,
    musicCount: musicTracks.length,
    totalBytes: projectBytes + clipBytes + audioBytes,
  };
}
