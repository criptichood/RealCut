'use client';

import { useEffect, useState } from 'react';

/**
 * Safely manages an Object URL for a Blob under React StrictMode by creating
 * and revoking the URL inside the same effect lifecycle without synchronous
 * setState calls.
 */
export function useBlobUrl(blob: Blob | null): string | null {
  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!blob) return;
    const objectUrl = URL.createObjectURL(blob);
    const timer = window.setTimeout(() => {
      setEntry({ blob, url: objectUrl });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  return blob && entry?.blob === blob ? entry.url : null;
}
