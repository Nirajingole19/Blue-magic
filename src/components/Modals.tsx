import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clapperboard,
  Link2,
  LogOut,
  MessageCircle,
  Send,
  Trash2,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { TRENDING_FILM_TAGS, WATCH_FORMATS } from '../data/cinemaCatalog';
import type {
  CinemaVideo,
  CinephileProfile,
  Film,
  FilmReview,
  ReviewComment,
  VideoComment,
} from '../types/cinema';
import {
  Avatar,
  FilmPosterImage,
} from './CinemaPrimitives';

// --- Discussion / Comment Drawer (Supports Reviews & Video Reels) ---
export function DiscussionDrawer({
  review,
  comments,
  profiles,
  currentUid,
  currentProfile,
  onClose,
  onAddComment,
  onDeleteComment,
  onOpenProfile,
  onRequestAuth,
}: {
  review: FilmReview | null;
  comments: ReviewComment[];
  profiles: Record<string, CinephileProfile>;
  currentUid: string | null;
  currentProfile: CinephileProfile | null;
  onClose: () => void;
  onAddComment: (review: FilmReview, text: string) => Promise<void> | void;
  onDeleteComment: (review: FilmReview, commentId: string) => Promise<void> | void;
  onOpenProfile: (uid: string) => void;
  onRequestAuth: () => void;
}) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (review && inputRef.current) {
      inputRef.current.focus();
    }
  }, [review]);

  if (!review) return null;
  const author = profiles[review.authorUid];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid) {
      onRequestAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAddComment(review, trimmed);
      setText('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bobble-surface rounded-t-3xl sm:rounded-[28px] flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Film Discussion{' '}
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 font-normal tabular-nums">
                ({comments.length})
              </span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38] transition-colors"
            aria-label="Close discussion"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Review Preview */}
        <div className="px-5 py-3 bg-indigo-50/75 dark:bg-[#050914]/75 border-b border-indigo-200 dark:border-sky-400/20 flex items-center gap-3">
          <div className="w-11 aspect-[3/4] rounded-md overflow-hidden border border-indigo-200 dark:border-sky-400/20 shrink-0">
            <FilmPosterImage
              posterUrl={review.posterUrl}
              title={review.filmTitle}
              className="w-full h-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {review.filmTitle}
            </p>
            <p className="text-xs text-blue-600 dark:text-sky-400 mt-0.5">
              @{author?.username || 'member'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
              {review.reviewText}
            </p>
          </div>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {comments.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <MessageCircle className="w-10 h-10 text-slate-400 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No replies in this thread yet
              </p>
              <p className="text-xs text-slate-500">
                Share your take on the cinematography, score, or ending.
              </p>
            </div>
          ) : (
            comments.map((c) => {
              const commenter = profiles[c.authorUid] || {
                uid: c.authorUid,
                username: 'member',
                displayName: 'Cinephile',
                bio: '',
                followersCount: 0,
                followingCount: 0,
                verified: false,
              };
              const isMine = currentUid !== null && c.authorUid === currentUid;
              return (
                <div key={c.id} className="flex items-start gap-3">
                  <Avatar
                    user={commenter}
                    size="sm"
                    onClick={() => {
                      onClose();
                      onOpenProfile(commenter.uid);
                    }}
                  />
                  <div className="flex-1 min-w-0 bobble-subcard px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(commenter.uid);
                        }}
                        className="text-xs font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-sky-400 transition-colors truncate"
                      >
                        {commenter.displayName}{' '}
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          @{commenter.username}
                        </span>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-slate-500">
                          {c.createdAtLabel}
                        </span>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(review, c.id)}
                            className="text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-sky-400 transition-colors"
                            aria-label="Delete comment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 mt-1 break-words">
                      {c.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Input */}
        {currentUid ? (
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-indigo-200 dark:border-sky-400/20 flex items-center gap-2.5"
          >
            <Avatar user={currentProfile} size="sm" />
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={600}
              placeholder="Add to the discussion..."
              className="flex-1 bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="bobble-btn neon-cta min-h-[42px] min-w-[42px] p-2.5 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center"
              aria-label="Send comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="p-4 border-t border-indigo-200 dark:border-sky-400/20 bg-indigo-50/75 dark:bg-[#050914]/70 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sign in with Google to join the discussion.
            </p>
            <button
              type="button"
              onClick={onRequestAuth}
              className="bobble-btn neon-cta px-4 py-2 text-white text-xs font-semibold"
            >
              Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Video Reel Discussion Drawer ---
export function VideoDiscussionDrawer({
  video,
  comments,
  profiles,
  currentUid,
  currentProfile,
  onClose,
  onAddComment,
  onDeleteComment,
  onOpenProfile,
  onRequestAuth,
}: {
  video: CinemaVideo | null;
  comments: VideoComment[];
  profiles: Record<string, CinephileProfile>;
  currentUid: string | null;
  currentProfile: CinephileProfile | null;
  onClose: () => void;
  onAddComment: (video: CinemaVideo, text: string) => Promise<void> | void;
  onDeleteComment: (video: CinemaVideo, commentId: string) => Promise<void> | void;
  onOpenProfile: (uid: string) => void;
  onRequestAuth: () => void;
}) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (video && inputRef.current) {
      inputRef.current.focus();
    }
  }, [video]);

  if (!video) return null;
  const author = profiles[video.authorUid];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid) {
      onRequestAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onAddComment(video, trimmed);
      setText('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bobble-surface rounded-t-3xl sm:rounded-[28px] flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <VideoIcon className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Reel Comments{' '}
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 font-normal tabular-nums">
                ({comments.length})
              </span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38] transition-colors"
            aria-label="Close reel comments"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-indigo-50/75 dark:bg-[#050914]/75 border-b border-indigo-200 dark:border-sky-400/20 flex items-center gap-3">
          <div className="w-11 aspect-[3/4] rounded-md overflow-hidden border border-indigo-200 dark:border-sky-400/20 shrink-0">
            <FilmPosterImage
              posterUrl={video.posterUrl}
              title={video.filmTitle}
              className="w-full h-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {video.title}
            </p>
            <p className="text-xs text-blue-600 dark:text-sky-400 mt-0.5 truncate">
              {video.filmTitle} · @{author?.username || 'member'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
              {video.caption}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {comments.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <MessageCircle className="w-10 h-10 text-slate-400 dark:text-slate-700 mx-auto" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No comments on this reel yet
              </p>
              <p className="text-xs text-slate-500">
                Start a conversation about this clip, shot blocking, or sound cue.
              </p>
            </div>
          ) : (
            comments.map((c) => {
              const commenter = profiles[c.authorUid] || {
                uid: c.authorUid,
                username: 'member',
                displayName: 'Cinephile',
                bio: '',
                followersCount: 0,
                followingCount: 0,
                verified: false,
              };
              const isMine = currentUid !== null && c.authorUid === currentUid;
              return (
                <div key={c.id} className="flex items-start gap-3">
                  <Avatar
                    user={commenter}
                    size="sm"
                    onClick={() => {
                      onClose();
                      onOpenProfile(commenter.uid);
                    }}
                  />
                  <div className="flex-1 min-w-0 bobble-subcard px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(commenter.uid);
                        }}
                        className="text-xs font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-sky-400 transition-colors truncate"
                      >
                        {commenter.displayName}{' '}
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          @{commenter.username}
                        </span>
                      </button>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-slate-500">
                          {c.createdAtLabel}
                        </span>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(video, c.id)}
                            className="text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-sky-400 transition-colors"
                            aria-label="Delete comment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-200 mt-1 break-words">
                      {c.text}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {currentUid ? (
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-indigo-200 dark:border-sky-400/20 flex items-center gap-2.5"
          >
            <Avatar user={currentProfile} size="sm" />
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={600}
              placeholder="Comment on this video reel..."
              className="flex-1 bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="bobble-btn neon-cta min-h-[42px] min-w-[42px] p-2.5 disabled:opacity-40 disabled:cursor-not-allowed text-white flex items-center justify-center"
              aria-label="Send reel comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="p-4 border-t border-indigo-200 dark:border-sky-400/20 bg-indigo-50/75 dark:bg-[#050914]/70 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Sign in with Google to comment on reels.
            </p>
            <button
              type="button"
              onClick={onRequestAuth}
              className="bobble-btn neon-cta px-4 py-2 text-white text-xs font-semibold"
            >
              Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Upload Video Modal ---
export function UploadVideoModal({
  films,
  onClose,
  onPublish,
}: {
  films: Film[];
  onClose: () => void;
  onPublish: (payload: {
    file: File | null;
    videoUrl: string;
    title: string;
    filmTitle: string;
    director: string;
    caption: string;
    durationSec: number;
    aspectLabel: string;
    posterUrl: string;
  }) => Promise<void>;
}) {
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [title, setTitle] = useState('');
  const [selectedFilmId, setSelectedFilmId] = useState<string>(films[0]?.id || 'custom');
  const [customFilmTitle, setCustomFilmTitle] = useState('');
  const [customDirector, setCustomDirector] = useState('');
  const [caption, setCaption] = useState('');
  const [durationSec, setDurationSec] = useState<number>(30);
  const [aspectLabel, setAspectLabel] = useState<string>('16:9 Widescreen');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFilePicked = (picked: File | undefined) => {
    if (!picked) return;
    if (!picked.type.startsWith('video/')) {
      setError('Please select a valid video file (MP4, WebM, MOV).');
      return;
    }
    if (picked.size > 150 * 1024 * 1024) {
      setError('Video clips up to 150 MB are supported.');
      return;
    }
    setError('');
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const nextUrl = URL.createObjectURL(picked);
    setFile(picked);
    setPreviewUrl(nextUrl);
    if (!title.trim()) {
      const cleanName = picked.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(cleanName.slice(0, 120));
    }
  };

  const appendHashtag = (tag: string) => {
    const token = `#${tag}`;
    if (caption.toLowerCase().includes(token.toLowerCase())) return;
    setCaption((prev) => (prev.trim() ? `${prev.trim()} ${token}` : `${token} `));
  };

  const chosenFilm = films.find((f) => f.id === selectedFilmId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (sourceMode === 'file' && !file) {
      setError('Please choose a video clip from your device to upload.');
      return;
    }
    if (sourceMode === 'url') {
      const cleanUrl = videoUrl.trim();
      if (!cleanUrl || (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://'))) {
        setError('Please enter a valid https:// video URL (.mp4 or .webm).');
        return;
      }
    }

    const finalTitle = title.trim();
    if (!finalTitle) {
      setError('Please enter a title for your video reel.');
      return;
    }

    const finalFilmTitle =
      selectedFilmId === 'custom'
        ? customFilmTitle.trim()
        : chosenFilm?.title || '';
    const finalDirector =
      selectedFilmId === 'custom'
        ? customDirector.trim()
        : chosenFilm?.director || '';

    if (!finalFilmTitle) {
      setError('Please select or enter the film title.');
      return;
    }

    const finalCaption = caption.trim();
    if (!finalCaption) {
      setError('Please add a brief caption or cinematography note.');
      return;
    }

    setSubmitting(true);
    try {
      await onPublish({
        file: sourceMode === 'file' ? file : null,
        videoUrl: sourceMode === 'url' ? videoUrl.trim().slice(0, 500) : '',
        title: finalTitle.slice(0, 140),
        filmTitle: finalFilmTitle.slice(0, 140),
        director: finalDirector.slice(0, 100),
        caption: finalCaption.slice(0, 600),
        durationSec: Math.max(1, Math.min(7200, Math.round(durationSec))),
        aspectLabel,
        posterUrl: chosenFilm?.posterUrl || '',
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload video reel.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bobble-surface rounded-t-3xl sm:rounded-[28px] overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Upload Cinema Reel
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close video uploader"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Source Toggle */}
          <div className="grid grid-cols-2 p-1 bg-indigo-50 dark:bg-[#050914] rounded-xl border border-indigo-200 dark:border-sky-400/20">
            <button
              type="button"
              onClick={() => setSourceMode('file')}
              className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                sourceMode === 'file'
                  ? 'neon-cta text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Video File
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`py-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
                sourceMode === 'url'
                  ? 'neon-cta text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Direct Video URL
            </button>
          </div>

          {sourceMode === 'file' ? (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                onChange={(e) => handleFilePicked(e.target.files?.[0])}
                className="hidden"
              />
              {!previewUrl ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFilePicked(e.dataTransfer.files?.[0]);
                  }}
                  className="w-full py-8 px-4 rounded-2xl border-2 border-dashed border-indigo-200 dark:border-sky-400/25 hover:border-blue-500 dark:hover:border-sky-400 bg-indigo-50/50 dark:bg-[#050914]/70 hover:bg-indigo-100/60 dark:hover:bg-[#111C38]/50 transition-colors flex flex-col items-center gap-2 text-center"
                >
                  <div className="w-11 h-11 rounded-xl bg-blue-500/15 dark:bg-blue-600/20 border border-blue-400/30 dark:border-sky-400/30 flex items-center justify-center">
                    <VideoIcon className="w-5 h-5 text-blue-600 dark:text-sky-400" />
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Click to select or drag & drop a video clip
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    MP4, WebM, or MOV · Stored locally for instant scroll-up playback
                  </p>
                </button>
              ) : (
                <div className="relative rounded-2xl overflow-hidden bg-black border border-indigo-200 dark:border-sky-400/25">
                  <video
                    src={previewUrl}
                    controls
                    playsInline
                    onLoadedMetadata={(e) => {
                      const vid = e.currentTarget;
                      if (Number.isFinite(vid.duration) && vid.duration > 0) {
                        setDurationSec(Math.round(vid.duration));
                      }
                      if (vid.videoWidth && vid.videoHeight) {
                        const ratio = vid.videoWidth / vid.videoHeight;
                        setAspectLabel(
                          ratio < 0.85
                            ? '9:16 Vertical'
                            : ratio > 2.1
                            ? '2.39:1 Scope'
                            : '16:9 Widescreen'
                        );
                      }
                    }}
                    className="w-full max-h-56 object-contain bg-black"
                  />
                  <div className="flex items-center justify-between px-3 py-2 bg-[#050914] border-t border-white/10 text-xs">
                    <span className="text-slate-300 truncate max-w-[70%]">
                      {file?.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-sky-400 hover:text-sky-300 font-semibold"
                    >
                      Replace Clip
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Direct Video Stream URL (.mp4 / .webm)
              </label>
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                maxLength={500}
                placeholder="https://example.com/scene-study.mp4"
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
              {videoUrl.trim().startsWith('http') && (
                <video
                  src={videoUrl.trim()}
                  controls
                  playsInline
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setDurationSec(Math.round(dur));
                    }
                  }}
                  className="w-full max-h-48 rounded-xl bg-black border border-indigo-200 dark:border-sky-400/20"
                />
              )}
            </div>
          )}

          {/* Reel Title */}
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Reel Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder="e.g., Wet Asphalt Reflections & Color Grading"
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
            />
          </div>

          {/* Related Film */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Featured Film
            </label>
            <select
              value={selectedFilmId}
              onChange={(e) => setSelectedFilmId(e.target.value)}
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
            >
              {films.map((film) => (
                <option key={film.id} value={film.id}>
                  {film.title} ({film.year}) — {film.director}
                </option>
              ))}
              <option value="custom">Another Film (Enter Title & Director)</option>
            </select>

            {selectedFilmId === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <input
                  type="text"
                  value={customFilmTitle}
                  onChange={(e) => setCustomFilmTitle(e.target.value)}
                  maxLength={140}
                  placeholder="Film title"
                  className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={customDirector}
                  onChange={(e) => setCustomDirector(e.target.value)}
                  maxLength={100}
                  placeholder="Director (optional)"
                  className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            )}
          </div>

          {/* Caption */}
          <div>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={600}
              placeholder="Describe the shot composition, lighting, or sound cue... Add #hashtags like #35mm or #cinematography."
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl p-3.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 resize-none"
            />
            <div className="flex justify-between items-center mt-1 text-[11px] text-slate-500">
              <span>Scroll-up reel caption</span>
              <span className="font-mono tabular-nums">{caption.length}/600</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {TRENDING_FILM_TAGS.slice(0, 6).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => appendHashtag(tag)}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-[#050914] hover:bg-blue-500/15 border border-indigo-200 dark:border-sky-400/20 hover:border-blue-500 dark:hover:border-sky-400/40 text-xs text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300 transition-colors"
              >
                #{tag}
              </button>
            ))}
          </div>

          {error && <p className="text-xs text-red-500 dark:text-sky-300">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-indigo-200 dark:border-sky-400/20">
            <button
              type="button"
              onClick={onClose}
              className="bobble-btn min-h-[42px] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-[#111C38] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bobble-btn neon-cta min-h-[42px] px-5 py-2 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed text-white"
            >
              {submitting ? 'Uploading...' : 'Publish Video Reel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Log & Review Composer Modal ---
export function LogReviewModal({
  films,
  initialFilm,
  onClose,
  onPublish,
}: {
  films: Film[];
  initialFilm?: Film | null;
  onClose: () => void;
  onPublish: (payload: {
    selectedFilm: Film | null;
    customFilm?: {
      title: string;
      year: number;
      director: string;
      runtimeMins: number;
      genres: string[];
      synopsis: string;
    };
    rating: number;
    hasSpoilers: boolean;
    watchFormat: string;
    reviewText: string;
  }) => Promise<void>;
}) {
  const [mode, setMode] = useState<'catalog' | 'custom'>('catalog');
  const [selectedFilmId, setSelectedFilmId] = useState<string>(
    initialFilm?.id || films[0]?.id || ''
  );
  const [customTitle, setCustomTitle] = useState('');
  const [customYear, setCustomYear] = useState('2024');
  const [customDirector, setCustomDirector] = useState('');
  const [customRuntime, setCustomRuntime] = useState('120');
  const [customGenre, setCustomGenre] = useState('Drama');

  const [watchFormat, setWatchFormat] = useState<string>(WATCH_FORMATS[0]);
  const [hasSpoilers, setHasSpoilers] = useState<boolean>(false);
  const [reviewText, setReviewText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedFilm = films.find((f) => f.id === selectedFilmId) || null;

  const appendHashtag = (tag: string) => {
    const token = `#${tag}`;
    if (reviewText.toLowerCase().includes(token.toLowerCase())) return;
    setReviewText((prev) => (prev.trim() ? `${prev.trim()} ${token}` : `${token} `));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedReview = reviewText.trim();
    if (!trimmedReview) {
      setError('Please write a short review or scene reflection.');
      return;
    }

    if (mode === 'custom') {
      const parsedYear = Number.parseInt(customYear, 10);
      const parsedRuntime = Number.parseInt(customRuntime, 10) || 110;
      if (!customTitle.trim() || !customDirector.trim()) {
        setError('Please enter both film title and director.');
        return;
      }
      if (Number.isNaN(parsedYear) || parsedYear < 1888 || parsedYear > 2035) {
        setError('Release year must be between 1888 and 2035.');
        return;
      }
      setSubmitting(true);
      try {
        await onPublish({
          selectedFilm: null,
          customFilm: {
            title: customTitle.trim().slice(0, 140),
            year: parsedYear,
            director: customDirector.trim().slice(0, 100),
            runtimeMins: Math.min(999, Math.max(1, parsedRuntime)),
            genres: [customGenre.trim().slice(0, 40) || 'Drama'],
            synopsis: `Logged by the Magic Blue community (${parsedYear}).`,
          },
          rating: 5,
          hasSpoilers,
          watchFormat,
          reviewText: trimmedReview.slice(0, 1200),
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to publish review.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!selectedFilm) {
      setError('Please select a film from the catalog.');
      return;
    }

    setSubmitting(true);
    try {
      await onPublish({
        selectedFilm,
        rating: 5,
        hasSpoilers,
        watchFormat,
        reviewText: trimmedReview.slice(0, 1200),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bobble-surface rounded-t-3xl sm:rounded-[28px] overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <Clapperboard className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Log & Review Film
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close composer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 p-1 bg-indigo-50 dark:bg-[#050914] rounded-xl border border-indigo-200 dark:border-sky-400/20">
            <button
              type="button"
              onClick={() => setMode('catalog')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'catalog'
                  ? 'neon-cta text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Select Catalog Film
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'custom'
                  ? 'neon-cta text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Add Another Film
            </button>
          </div>

          {mode === 'catalog' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Film
              </label>
              <select
                value={selectedFilmId}
                onChange={(e) => setSelectedFilmId(e.target.value)}
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              >
                {films.map((film) => (
                  <option key={film.id} value={film.id}>
                    {film.title} ({film.year}) — {film.director}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bobble-subcard p-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Film Title
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  maxLength={140}
                  placeholder="e.g., In the Mood for Love"
                  className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Director
                </label>
                <input
                  type="text"
                  value={customDirector}
                  onChange={(e) => setCustomDirector(e.target.value)}
                  maxLength={100}
                  placeholder="e.g., Wong Kar-wai"
                  className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Year
                  </label>
                  <input
                    type="number"
                    min={1888}
                    max={2035}
                    value={customYear}
                    onChange={(e) => setCustomYear(e.target.value)}
                    className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Runtime (m)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={customRuntime}
                    onChange={(e) => setCustomRuntime(e.target.value)}
                    className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Primary Genre
                </label>
                <input
                  type="text"
                  value={customGenre}
                  onChange={(e) => setCustomGenre(e.target.value)}
                  maxLength={40}
                  placeholder="Drama, Sci-Fi, Noir..."
                  className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {/* Watch Format + Spoiler Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Screening Format
              </label>
              <select
                value={watchFormat}
                onChange={(e) => setWatchFormat(e.target.value)}
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                {WATCH_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 cursor-pointer hover:border-blue-500 dark:hover:border-sky-400/40">
              <input
                type="checkbox"
                checked={hasSpoilers}
                onChange={(e) => setHasSpoilers(e.target.checked)}
                className="accent-blue-600 w-4 h-4 rounded"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                Contains Spoilers
              </span>
            </label>
          </div>

          {/* Review Text */}
          <div>
            <textarea
              rows={4}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              maxLength={1200}
              placeholder="Write your review, cinematography notes, or scene reaction... Use #hashtags like #neonoir or #35mm."
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl p-3.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 resize-none"
            />
            <div className="flex justify-between items-center mt-1 text-[11px] text-slate-500">
              <span>Critique + #hashtags</span>
              <span className="font-mono tabular-nums">{reviewText.length}/1200</span>
            </div>
          </div>

          {/* Quick Hashtags */}
          <div className="flex flex-wrap gap-1.5">
            {TRENDING_FILM_TAGS.slice(0, 6).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => appendHashtag(tag)}
                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-[#050914] hover:bg-blue-500/15 border border-indigo-200 dark:border-sky-400/20 hover:border-blue-500 dark:hover:border-sky-400/40 text-xs text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300 transition-colors"
              >
                #{tag}
              </button>
            ))}
          </div>

          {error && <p className="text-xs text-red-500 dark:text-sky-300">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-indigo-200 dark:border-sky-400/20">
            <button
              type="button"
              onClick={onClose}
              className="bobble-btn min-h-[42px] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-[#111C38] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !reviewText.trim()}
              className="bobble-btn neon-cta min-h-[42px] px-5 py-2 text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed text-white"
            >
              {submitting ? 'Publishing...' : 'Publish Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Edit Profile Modal ---
export function EditProfileModal({
  profile,
  onClose,
  onSave,
}: {
  profile: CinephileProfile;
  onClose: () => void;
  onSave: (updates: {
    displayName: string;
    username: string;
    bio: string;
    location: string;
    favoriteDirector: string;
    favoriteFilms: string[];
  }) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [location, setLocation] = useState(profile.location || '');
  const [favoriteDirector, setFavoriteDirector] = useState(
    profile.favoriteDirector || ''
  );
  const [favoriteFilmsText, setFavoriteFilmsText] = useState(
    (profile.favoriteFilms || []).join(', ')
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanHandle = username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 30);
    if (!displayName.trim() || cleanHandle.length < 2) {
      setError('Display name and username (min 2 letters/numbers) are required.');
      return;
    }

    const favoriteFilms = favoriteFilmsText
      .split(',')
      .map((s) => s.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 4);

    setSaving(true);
    try {
      await onSave({
        displayName: displayName.trim().slice(0, 60),
        username: cleanHandle,
        bio: bio.trim().slice(0, 240),
        location: location.trim().slice(0, 60),
        favoriteDirector: favoriteDirector.trim().slice(0, 80),
        favoriteFilms,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bobble-surface rounded-t-3xl sm:rounded-[28px] overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Edit Cinephile Profile
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close edit profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={30}
                required
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={240}
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                City / Theater
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={60}
                placeholder="e.g., Paris, FR"
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Favorite Director
              </label>
              <input
                type="text"
                value={favoriteDirector}
                onChange={(e) => setFavoriteDirector(e.target.value)}
                maxLength={80}
                placeholder="e.g., Akira Kurosawa"
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Four Favorites (comma separated)
            </label>
            <input
              type="text"
              value={favoriteFilmsText}
              onChange={(e) => setFavoriteFilmsText(e.target.value)}
              placeholder="Chungking Express, Stalker, Sunset Blvd, Amélie"
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {error && <p className="text-xs text-red-500 dark:text-sky-300">{error}</p>}

          <div className="flex justify-end gap-2 pt-2 border-t border-indigo-200 dark:border-sky-400/20">
            <button
              type="button"
              onClick={onClose}
              className="bobble-btn min-h-[42px] px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bobble-btn neon-cta min-h-[42px] px-5 py-2 text-sm font-semibold disabled:opacity-40 text-white"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Google Auth & Onboarding Modal ---
export function AuthModal({
  isSignedIn,
  needsOnboarding,
  defaultDisplayName,
  defaultUsername,
  onGoogleSignIn,
  onCompleteOnboarding,
  onSignOut,
  onClose,
}: {
  isSignedIn: boolean;
  needsOnboarding: boolean;
  defaultDisplayName: string;
  defaultUsername: string;
  onGoogleSignIn: () => Promise<void>;
  onCompleteOnboarding: (payload: {
    displayName: string;
    username: string;
    bio: string;
    favoriteDirector: string;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}) {
  const [displayName, setDisplayName] = useState(defaultDisplayName);
  const [username, setUsername] = useState(defaultUsername);
  const [bio, setBio] = useState('Tracking 35mm screenings, midnight double features, and cinema reels.');
  const [favoriteDirector, setFavoriteDirector] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (defaultDisplayName) setDisplayName(defaultDisplayName);
    if (defaultUsername) setUsername(defaultUsername);
  }, [defaultDisplayName, defaultUsername]);

  const handleGoogleClick = async () => {
    setError('');
    setBusy(true);
    try {
      await onGoogleSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 30);
    if (!displayName.trim() || cleanUser.length < 2) {
      setError('Display name and username (min 2 letters/numbers) are required.');
      return;
    }
    setBusy(true);
    try {
      await onCompleteOnboarding({
        displayName: displayName.trim().slice(0, 60),
        username: cleanUser,
        bio: bio.trim().slice(0, 240),
        favoriteDirector: favoriteDirector.trim().slice(0, 80),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4 animate-page-enter"
      onClick={() => {
        if (!needsOnboarding) onClose();
      }}
    >
      <div
        className="w-full max-w-md bobble-surface rounded-[28px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png"
                alt="Magic Blue"
                className="w-11 h-11 rounded-2xl object-cover shadow-lg shadow-blue-900/40 shrink-0"
              />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Magic Blue
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {needsOnboarding
                    ? 'Finish setting up your cinephile handle'
                    : 'Sign in to review, rate, and share video reels'}
                </p>
              </div>
            </div>
            {!needsOnboarding && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {needsOnboarding ? (
            <form onSubmit={handleOnboardingSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={60}
                  required
                  className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Username
                </label>
                <div className="relative">
                  <span className="text-slate-400 dark:text-slate-500 text-sm absolute left-3.5 top-1/2 -translate-y-1/2 font-mono">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    maxLength={30}
                    required
                    className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl pl-8 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Favorite Director (optional)
                </label>
                <input
                  type="text"
                  value={favoriteDirector}
                  onChange={(e) => setFavoriteDirector(e.target.value)}
                  maxLength={80}
                  placeholder="e.g., Céline Sciamma"
                  className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Short Bio
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white resize-none"
                />
              </div>

              {error && <p className="text-xs text-red-500 dark:text-sky-300">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="bobble-btn neon-cta min-h-[44px] w-full py-2.5 disabled:opacity-40 text-white font-semibold text-sm"
              >
                {busy ? 'Creating Profile...' : 'Enter Magic Blue'}
              </button>
            </form>
          ) : isSignedIn ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                You are currently signed in to Magic Blue.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onSignOut();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="bobble-btn min-h-[44px] w-full py-2.5 px-4 bg-white/90 dark:bg-[#050914] hover:bg-indigo-100/70 dark:hover:bg-[#111C38] border border-indigo-200 dark:border-sky-400/20 text-blue-600 dark:text-sky-400 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                Sign in with your Google account to rate films, upload video reels, maintain your watchlist, and join discussions.
              </p>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleClick}
                className="bobble-btn min-h-[46px] w-full py-3 px-4 bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-60 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-md"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.02c-1.08.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.96H1.29v3.11A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.26A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.26V6.63H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.37l3.99-3.11z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.77c1.76 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.99 3.11c.95-2.85 3.6-4.97 6.72-4.97z"
                  />
                </svg>
                {busy ? 'Signing in...' : 'Continue with Google'}
              </button>

              {error && <p className="text-xs text-red-500 dark:text-sky-300">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
