import JSZip from 'jszip';
import type { CutClip, CutFolder } from '../types/cutter.types';
import { getExtensionFromMime, sanitizeFileName } from '../utils/timecode';

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadVideoBlob(
  blob: Blob,
  baseName: string,
  mimeType: string,
): void {
  const ext = getExtensionFromMime(mimeType);
  const filename = `${sanitizeFileName(baseName)}.${ext}`;
  triggerBrowserDownload(blob, filename);
}

export function downloadSingleClip(clip: CutClip, folderName?: string): void {
  const ext = getExtensionFromMime(clip.mimeType);
  const prefix = folderName ? `${sanitizeFileName(folderName)}_` : '';
  const order = String(clip.index + 1).padStart(2, '0');
  const titleSlug = sanitizeFileName(clip.title);
  const filename = `${prefix}${order}_${titleSlug}.${ext}`;
  triggerBrowserDownload(clip.videoBlob, filename);
}

export async function downloadFolderAsZip(
  folder: CutFolder,
  clips: CutClip[],
): Promise<void> {
  if (clips.length === 0) return;

  const zip = new JSZip();
  const folderSlug = sanitizeFileName(folder.name);
  const root = zip.folder(folderSlug);
  if (!root) return;

  const manifestLines = [
    `Folder: ${folder.name}`,
    `Source Project: ${folder.projectName}`,
    `Target Interval: ${folder.targetIntervalSeconds}s`,
    `Clips: ${clips.length}`,
    '',
    'Clip Index | Title | Range | Duration',
  ];

  for (const clip of clips) {
    const ext = getExtensionFromMime(clip.mimeType);
    const order = String(clip.index + 1).padStart(2, '0');
    const fileName = `${order}_${sanitizeFileName(clip.title)}.${ext}`;
    root.file(fileName, clip.videoBlob);
    manifestLines.push(
      `${order} | ${clip.title} | ${clip.startTime.toFixed(2)}s - ${clip.endTime.toFixed(2)}s | ${clip.duration.toFixed(2)}s`,
    );
  }

  root.file('cut-manifest.txt', manifestLines.join('\n'));

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBrowserDownload(zipBlob, `${folderSlug}.zip`);
}
