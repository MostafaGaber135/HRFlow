// A request's file, fetched with the session (there is no public URL) and kept only while the viewer is open.
// The object URL is revoked when the viewer closes, so the file does not stay in memory.
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiDownload } from '@/lib/api-client';
import { saveFile } from '@/lib/save-file';

export const attachmentPath = (requestId: string) => `/leave/requests/${requestId}/attachment`;

export function useAttachmentFile(requestId: string) {
  const file = useQuery({
    queryKey: ['leave', 'attachment', requestId],
    queryFn: () => apiDownload(attachmentPath(requestId)),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  const url = useObjectUrl(file.data);
  return { blob: file.data, url, failed: file.isError, retry: () => void file.refetch() };
}

/** An object URL for the blob that lives as long as the component; StrictMode's extra run makes a fresh one. */
function useObjectUrl(blob: Blob | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return undefined;
    const objectUrl = URL.createObjectURL(blob);
    let current = true;
    queueMicrotask(() => {
      if (current) setUrl(objectUrl);
    });
    return () => {
      current = false;
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);
  return blob ? url : null;
}

export function saveAttachment(blob: Blob, name: string): void {
  saveFile(blob, name);
}
