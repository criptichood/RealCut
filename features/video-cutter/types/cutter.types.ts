export type StudioView =
  | 'dashboard'
  | 'projects'
  | 'folders'
  | 'music-library'
  | 'editor';

export type VoiceoverVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type VoiceoverModel =
  | 'gemini-3.8-flash-lite-tts'
  | 'gemini-3.8-flash-tts';

export type ScriptPlannerModel =
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen';

export type VideoNarrationGoal =
  | 'commercial'
  | 'explainer'
  | 'social'
  | 'documentary';

export type SegmentMediaType = 'video' | 'image';

export type SegmentTransitionType =
  | 'none'
  | 'crossfade'
  | 'fade-black'
  | 'slide-left'
  | 'slide-up'
  | 'wipe-left'
  | 'zoom-in';

export interface SegmentTransition {
  type: SegmentTransitionType;
  duration: number;
}

export type ExportQuality = 'standard' | 'high' | 'max';

export interface TimelineSegment {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  enabled: boolean;
  mediaType?: SegmentMediaType;
  sourceStartTime?: number;
  sourceEndTime?: number;
  imageDataUrl?: string;
  transitionOut?: SegmentTransition;
  muteOriginalAudio?: boolean;
  voiceoverScript?: string;
  voiceoverVoice?: VoiceoverVoice;
  voiceoverStyle?: string;
  voiceoverModel?: VoiceoverModel;
  voiceoverDuration?: number;
  sceneSummary?: string;
  onScreenText?: string;
  soundCue?: string;
}

export interface TimelineMarker {
  id: string;
  time: number;
  label?: string;
}

export interface DeletedGap {
  startTime: number;
  endTime: number;
}

export type VoiceoverSource = 'ai' | 'recorded' | 'uploaded';

export interface VoiceoverAsset {
  segmentId: string;
  projectId: string;
  blob: Blob;
  mimeType: string;
  duration: number;
  source?: VoiceoverSource;
  label?: string;
  voice: VoiceoverVoice;
  model: VoiceoverModel;
  script: string;
  style: string;
  createdAt: number;
}

export type MusicGeneratorModel = 'lyria-4' | 'lyria-3-clip-preview';

export type BackgroundMusicSource = 'uploaded' | 'ai-lyria' | 'builtin-bed';

export interface BackgroundAudioTrack {
  projectId: string;
  libraryTrackId?: string;
  fileName: string;
  mimeType: string;
  duration: number;
  volume: number;
  muted: boolean;
  blob: Blob;
  source?: BackgroundMusicSource;
  model?: string;
  prompt?: string;
  interactionId?: string;
  updatedAt: number;
}

export interface SavedMusicTrack {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  duration: number;
  size: number;
  blob: Blob;
  source: BackgroundMusicSource;
  model?: string;
  prompt?: string;
  interactionId?: string;
  sourceProjectName?: string;
  createdAt: number;
}

export type ProjectType = 'video' | 'images';

export interface StagedImageItem {
  id: string;
  name: string;
  fileName: string;
  size: number;
  width: number;
  height: number;
  dataUrl: string;
  thumbnailDataUrl: string;
}

export interface PendingVideoDraft {
  file: File;
  name: string;
  duration: number;
  width: number;
  height: number;
  size: number;
  mimeType: string;
  posterDataUrl: string;
  filmstripFrames: string[];
}

export interface VideoProject {
  id: string;
  name: string;
  projectType?: ProjectType;
  fileName: string;
  mimeType: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  intervalSeconds: number;
  posterDataUrl: string;
  filmstripFrames: string[];
  videoBlob: Blob;
  segments: TimelineSegment[];
  markers?: TimelineMarker[];
  muteOriginalAudio?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type VideoProjectSummary = Omit<VideoProject, 'videoBlob'>;

export interface CutFolder {
  id: string;
  projectId: string;
  projectName: string;
  name: string;
  targetIntervalSeconds: number;
  clipCount: number;
  totalDuration: number;
  totalSize: number;
  createdAt: number;
}

export interface CutClip {
  id: string;
  folderId: string;
  projectId: string;
  index: number;
  title: string;
  startTime: number;
  endTime: number;
  duration: number;
  size: number;
  mimeType: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  videoBlob: Blob;
  createdAt: number;
}

export interface CutProgressState {
  isRunning: boolean;
  folderName: string;
  currentClipIndex: number;
  totalClips: number;
  currentClipTitle: string;
  currentClipPercent: number;
  overallPercent: number;
  error: string | null;
}

export interface StorageUsageSummary {
  projectCount: number;
  folderCount: number;
  clipCount: number;
  musicCount: number;
  totalBytes: number;
}
