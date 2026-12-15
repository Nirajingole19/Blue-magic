import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Film as FilmIcon,
  Flag,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  MessageSquare,
  PenLine,
  Send,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import type {
  CinephileProfile,
  Film,
  PostComment,
  SocialPost,
} from '../types/cinema';
import { Avatar } from './CinemaPrimitives';

export function CreateHubModal({
  films,
  onClose,
  onPublishPhotoPost,
  onOpenVideoUploader,
  onOpenReviewComposer,
  onOpenAiStudio,
}: {
  films: Film[];
  onClose: () => void;
  onPublishPhotoPost: (payload: {
    file: File | null;
    imageUrl: string;
    caption: string;
    filmTitle: string;
  }) => Promise<void> | void;
  onOpenVideoUploader: () => void;
  onOpenReviewComposer: () => void;
  onOpenAiStudio: () => void;
}) {
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>('file');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [caption, setCaption] = useState('');
  const [filmTitle, setFilmTitle] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('Image must be 25 MB or smaller.');
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setError('');
  };

  const handleSubmitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const cleanUrl = imageUrl.trim();
    if (sourceMode === 'file' && !photoFile) {
      setError('Choose a photo from your device first.');
      return;
    }
    if (sourceMode === 'url' && !cleanUrl) {
      setError('Paste an image URL (https://...).');
      return;
    }
    if (!caption.trim()) {
      setError('Write a caption for your post.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onPublishPhotoPost({
        file: sourceMode === 'file' ? photoFile : null,
        imageUrl: sourceMode === 'url' ? cleanUrl : '',
        caption: caption.trim(),
        filmTitle: filmTitle.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish photo.');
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
        className="w-full sm:max-w-xl bobble-surface rounded-t-3xl sm:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <Upload className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              Create Post
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close create dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Mode Switcher */}
        <div className="px-5 pt-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenVideoUploader();
            }}
            className="bobble-btn min-h-[42px] py-2.5 px-3 bg-indigo-50/80 dark:bg-[#050914] hover:bg-indigo-100 dark:hover:bg-[#111C38] border border-indigo-200 dark:border-sky-400/20 hover:border-blue-500 dark:hover:border-sky-400/50 text-xs font-semibold text-blue-700 dark:text-sky-300 flex items-center justify-center gap-1.5"
          >
            <VideoIcon className="w-4 h-4" />
            Upload Video
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenReviewComposer();
            }}
            className="bobble-btn min-h-[42px] py-2.5 px-3 bg-indigo-50/80 dark:bg-[#050914] hover:bg-indigo-100 dark:hover:bg-[#111C38] border border-indigo-200 dark:border-sky-400/20 hover:border-blue-500 dark:hover:border-sky-400/50 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
          >
            <PenLine className="w-4 h-4 text-blue-600 dark:text-sky-400" />
            Film Review
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAiStudio();
            }}
            className="bobble-btn min-h-[42px] py-2.5 px-3 bg-indigo-50/80 dark:bg-[#050914] hover:bg-indigo-100 dark:hover:bg-[#111C38] border border-indigo-200 dark:border-sky-400/20 hover:border-purple-500 dark:hover:border-purple-400/50 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            AI Studio
          </button>
        </div>

        <form
          onSubmit={handleSubmitPhoto}
          className="flex-1 overflow-y-auto p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-blue-600 dark:text-sky-400" />
              Upload Photo Post
            </p>
            <div className="inline-flex p-1 rounded-xl bg-indigo-50 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20">
              <button
                type="button"
                onClick={() => setSourceMode('file')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  sourceMode === 'file'
                    ? 'neon-cta text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Device File
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('url')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  sourceMode === 'url'
                    ? 'neon-cta text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Image URL
              </button>
            </div>
          </div>

          {sourceMode === 'file' ? (
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              {!previewUrl ? (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="w-full py-8 px-4 rounded-2xl border-2 border-dashed border-indigo-200 dark:border-sky-400/25 hover:border-blue-500 dark:hover:border-sky-400/60 bg-indigo-50/50 dark:bg-[#050914]/60 flex flex-col items-center justify-center gap-2 transition-colors"
                >
                  <ImageIcon className="w-7 h-7 text-blue-600 dark:text-sky-400" />
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Choose Photo from Device
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    JPG, PNG, or WebP up to 25 MB
                  </span>
                </button>
              ) : (
                <div className="relative rounded-2xl overflow-hidden border border-indigo-200 dark:border-sky-400/25 bg-black">
                  <img
                    src={previewUrl}
                    alt="Selected upload preview"
                    className="w-full max-h-60 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (previewUrl) URL.revokeObjectURL(previewUrl);
                      setPhotoFile(null);
                      setPreviewUrl('');
                    }}
                    className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/75 text-xs text-white border border-white/15"
                  >
                    Change
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="relative">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                maxLength={500}
                placeholder="https://example.com/cinema-still.jpg"
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Film Tag (Optional)
            </label>
            <div className="flex items-center gap-2">
              <FilmIcon className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
              <input
                type="text"
                list="magic-blue-films-list"
                value={filmTitle}
                onChange={(e) => setFilmTitle(e.target.value)}
                maxLength={140}
                placeholder="e.g., Nocturne at Platform 9"
                className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
              <datalist id="magic-blue-films-list">
                {films.map((f) => (
                  <option key={f.id} value={f.title} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Caption
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              maxLength={1200}
              placeholder="Share a frame study, behind-the-scenes still, or cinema moment... #35mm #magicblue"
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl p-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 resize-none"
            />
          </div>

          {error && <p className="text-xs text-red-500 dark:text-red-400 font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="bobble-btn min-h-[42px] px-4 py-2 text-sm text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bobble-btn neon-cta min-h-[42px] px-5 py-2 disabled:opacity-50 text-white text-sm font-semibold"
            >
              {submitting ? 'Publishing...' : 'Publish Photo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PostDiscussionDrawer({
  post,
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
  post: SocialPost | null;
  comments: PostComment[];
  profiles: Record<string, CinephileProfile>;
  currentUid: string | null;
  currentProfile: CinephileProfile | null;
  onClose: () => void;
  onAddComment: (post: SocialPost, text: string) => Promise<void> | void;
  onDeleteComment: (post: SocialPost, commentId: string) => Promise<void> | void;
  onOpenProfile: (uid: string) => void;
  onRequestAuth: () => void;
}) {
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!post) return null;
  const author = profiles[post.authorUid];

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
      await onAddComment(post, trimmed);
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
            <MessageCircle className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h3 className="font-semibold text-slate-900 dark:text-white">
              Post Comments{' '}
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400 font-normal tabular-nums">
                ({comments.length})
              </span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close comments"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 bg-indigo-50/75 dark:bg-[#050914]/70 border-b border-indigo-200 dark:border-sky-400/20">
          <p className="text-xs text-blue-600 dark:text-sky-400 font-semibold">
            @{author?.username || 'member'}
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
            {post.caption}
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
          {comments.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-8">
              No comments yet. Start the conversation below.
            </p>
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
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {commenter.displayName}{' '}
                        <span className="text-slate-500 dark:text-slate-400 font-normal">
                          @{commenter.username}
                        </span>
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-slate-500">
                          {c.createdAtLabel}
                        </span>
                        {isMine && (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(post, c.id)}
                            className="text-slate-400 dark:text-slate-500 hover:text-blue-600 dark:hover:text-sky-400"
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
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={600}
              placeholder="Write a comment..."
              className="flex-1 bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-4 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="bobble-btn neon-cta min-h-[42px] min-w-[42px] p-2.5 disabled:opacity-40 text-white flex items-center justify-center"
              aria-label="Send comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="p-4 border-t border-indigo-200 dark:border-sky-400/20 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in to reply.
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

export function FollowersModal({
  mode,
  targetUser,
  users,
  currentUid,
  isFollowingUid,
  onToggleFollow,
  onOpenProfile,
  onMessageUser,
  onClose,
}: {
  mode: 'followers' | 'following';
  targetUser: CinephileProfile;
  users: CinephileProfile[];
  currentUid: string | null;
  isFollowingUid: (uid: string) => boolean;
  onToggleFollow: (uid: string) => void;
  onOpenProfile: (uid: string) => void;
  onMessageUser: (uid: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bobble-surface rounded-t-3xl sm:rounded-[28px] max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-blue-600 dark:text-sky-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {mode === 'followers' ? 'Followers' : 'Following'} · @{targetUser.username}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close list"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {users.length === 0 ? (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-8">
              {mode === 'followers'
                ? 'No followers recorded yet.'
                : 'Not following anyone yet.'}
            </p>
          ) : (
            users.map((u) => {
              const following = isFollowingUid(u.uid);
              const isMe = currentUid === u.uid;
              return (
                <div
                  key={u.uid}
                  className="bobble-subcard flex items-center justify-between gap-2.5 p-2.5"
                >
                  <div
                    onClick={() => {
                      onClose();
                      onOpenProfile(u.uid);
                    }}
                    className="flex items-center gap-2.5 min-w-0 cursor-pointer"
                  >
                    <Avatar user={u} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {u.displayName}
                        </p>
                        {u.verified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        @{u.username}
                      </p>
                    </div>
                  </div>

                  {!isMe && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!u.isEditorial && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onMessageUser(u.uid);
                          }}
                          className="bobble-btn min-h-[36px] p-2 bg-white dark:bg-[#111C38] hover:bg-blue-500/15 border border-indigo-200 dark:border-sky-400/20 text-blue-600 dark:text-sky-300"
                          aria-label={`Message ${u.displayName}`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleFollow(u.uid)}
                        className={`bobble-btn min-h-[36px] px-3 py-1.5 text-xs font-semibold border ${
                          following
                            ? 'bg-white dark:bg-[#111C38] text-slate-700 dark:text-slate-300 border-indigo-200 dark:border-sky-400/20'
                            : 'neon-cta text-white border-transparent'
                        }`}
                      >
                        {following ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function ReportModal({
  target,
  onClose,
  onSubmitReport,
}: {
  target: {
    targetType: 'post' | 'review' | 'video' | 'user';
    targetId: string;
    targetLabel: string;
    targetAuthorUid?: string;
  } | null;
  onClose: () => void;
  onSubmitReport: (reason: string) => Promise<void> | void;
}) {
  const [reason, setReason] = useState('Spam or misleading content');
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!target) return null;

  const presets = [
    'Spam or misleading content',
    'Harassment or abusive behavior',
    'Unmarked spoilers or graphic imagery',
    'Impersonation or copyright issue',
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const combined = customNote.trim()
        ? `${reason}: ${customNote.trim()}`
        : reason;
      await onSubmitReport(combined.slice(0, 300));
      onClose();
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
        className="w-full sm:max-w-md bobble-surface rounded-t-3xl sm:rounded-[28px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5">
            <Flag className="w-5 h-5 text-amber-500 dark:text-amber-400" />
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Report {target.targetType}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            aria-label="Close report dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
            Target:{' '}
            <span className="text-slate-900 dark:text-white font-medium">
              {target.targetLabel}
            </span>
          </p>

          <div className="space-y-2">
            {presets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setReason(preset)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium border transition-colors ${
                  reason === preset
                    ? 'bg-blue-500/15 border-blue-500 dark:border-sky-400 text-slate-900 dark:text-white font-semibold'
                    : 'bg-white/90 dark:bg-[#050914] border-indigo-200 dark:border-sky-400/20 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400/40'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            maxLength={180}
            placeholder="Optional extra details for moderators..."
            className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl p-3 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 resize-none"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="bobble-btn min-h-[40px] px-4 py-2 text-xs text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-[#111C38]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="bobble-btn min-h-[40px] px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold"
            >
              {submitting ? 'Submitting...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
