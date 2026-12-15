import { auth } from '../firebase';
import type { GifItem, UploadedChatMedia } from '../types/cinema';

export const ALLOWED_CHAT_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const ALLOWED_CHAT_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export const ALLOWED_CHAT_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
]);

export const ALLOWED_CHAT_FILE_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export function validateChatAttachment(
  file: Blob,
  kind: 'image' | 'video' | 'audio' | 'file',
  fileName?: string
): string | null {
  const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
  if (kind === 'image') {
    if (!ALLOWED_CHAT_IMAGE_TYPES.has(baseMime)) {
      return 'Unsupported image format. Please choose JPG, PNG, WebP, or GIF.';
    }
    if (file.size > 8 * 1024 * 1024) {
      return 'Image must be 8 MB or smaller.';
    }
    return null;
  }
  if (kind === 'video') {
    if (!ALLOWED_CHAT_VIDEO_TYPES.has(baseMime)) {
      return 'Unsupported video format. Please choose MP4, WebM, or MOV.';
    }
    if (file.size > 25 * 1024 * 1024) {
      return 'Video must be 25 MB or smaller.';
    }
    return null;
  }
  if (kind === 'audio') {
    if (!ALLOWED_CHAT_AUDIO_TYPES.has(baseMime)) {
      return 'Unsupported voice recording format.';
    }
    if (file.size > 10 * 1024 * 1024) {
      return 'Voice message must be 10 MB or smaller.';
    }
    return null;
  }

  const ext = (fileName || '').split('.').pop()?.toLowerCase() || '';
  const hasAllowedExt = ['pdf', 'txt', 'csv', 'zip', 'doc', 'docx'].includes(ext);
  if (!ALLOWED_CHAT_FILE_TYPES.has(baseMime) && !hasAllowedExt) {
    return 'Unsupported file type. Allowed: PDF, TXT, CSV, ZIP, DOC, DOCX.';
  }
  if (file.size > 10 * 1024 * 1024) {
    return 'File attachment must be 10 MB or smaller.';
  }
  return null;
}

export async function uploadChatMedia(
  conversationId: string,
  blob: Blob,
  fileName: string,
  fallbackMime = 'application/octet-stream'
): Promise<UploadedChatMedia> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in required before uploading attachments.');
  }
  const idToken = await user.getIdToken();
  const baseMime = (blob.type || fallbackMime).split(';')[0].trim().toLowerCase();

  const url = `/api/messages/upload?conversationId=${encodeURIComponent(
    conversationId
  )}&filename=${encodeURIComponent(fileName)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': baseMime,
    },
    body: blob,
  });

  const data = (await res.json()) as UploadedChatMedia & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Failed to upload media attachment.');
  }
  return data;
}

export async function fetchGifs(
  queryText: string,
  limitCount = 18
): Promise<{
  configured: boolean;
  provider: 'giphy' | 'tenor' | null;
  gifs: GifItem[];
  message?: string;
}> {
  const trimmed = queryText.trim();
  const endpoint = trimmed
    ? `/api/gifs/search?q=${encodeURIComponent(trimmed)}&limit=${limitCount}`
    : `/api/gifs/trending?limit=${limitCount}`;

  const res = await fetch(endpoint);
  const data = (await res.json()) as {
    configured?: boolean;
    provider?: 'giphy' | 'tenor' | null;
    gifs?: GifItem[];
    message?: string;
    error?: string;
  };
  if (!res.ok && data.error) {
    throw new Error(data.error);
  }
  return {
    configured: Boolean(data.configured),
    provider: data.provider ?? null,
    gifs: Array.isArray(data.gifs) ? data.gifs : [],
    message: data.message,
  };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds?: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatLastSeen(lastSeenMs?: number): string {
  if (!lastSeenMs) return 'Offline';
  const diff = Math.max(0, Date.now() - lastSeenMs);
  const mins = Math.floor(diff / 60000);
  if (mins < 2) return 'Last seen just now';
  if (mins < 60) return `Last seen ${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Last seen ${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Last seen yesterday';
  return `Last seen ${days}d ago`;
}

export async function requestBrowserNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    const res = await Notification.requestPermission();
    return res === 'granted';
  } catch {
    return false;
  }
}

export function notifyDesktopNewMessage(opts: {
  title: string;
  body: string;
  tag: string;
  icon?: string;
  onClick?: () => void;
}): void {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return;
  }
  try {
    const notif = new Notification(opts.title, {
      body: opts.body,
      tag: opts.tag,
      icon:
        opts.icon ||
        '/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png',
    });
    if (opts.onClick) {
      notif.onclick = () => {
        window.focus();
        opts.onClick?.();
        notif.close();
      };
    }
  } catch {
    // ignore browser notification restriction errors
  }
}
