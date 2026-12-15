import { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Clapperboard,
  Flag,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CinephileProfile, SocialPost } from '../types/cinema';
import { loadLocalVideoObjectUrl } from '../utils/videoStorage';
import { Avatar, ReviewTextWithTags } from './CinemaPrimitives';

interface PostCardProps {
  post: SocialPost;
  author: CinephileProfile;
  currentUid: string | null;
  isFollowing: boolean;
  isLiked: boolean;
  isBookmarked?: boolean;
  onToggleFollow: (targetUid: string) => void;
  onToggleLike: (post: SocialPost) => void;
  onToggleBookmark?: (post: SocialPost) => void;
  onOpenComments: (postId: string) => void;
  onShare: (post: SocialPost) => void;
  onOpenProfile: (uid: string) => void;
  onTagClick: (tag: string) => void;
  onDeletePost: (post: SocialPost) => void;
  onReportPost?: (post: SocialPost) => void;
}

export function PostCard({
  post,
  author,
  currentUid,
  isFollowing,
  isLiked,
  isBookmarked = false,
  onToggleFollow,
  onToggleLike,
  onToggleBookmark,
  onOpenComments,
  onShare,
  onOpenProfile,
  onTagClick,
  onDeletePost,
  onReportPost,
}: PostCardProps) {
  const [resolvedMediaUrl, setResolvedMediaUrl] = useState(post.mediaUrl || '');
  const [mediaMissing, setMediaMissing] = useState(false);
  const [imgError, setImgError] = useState(false);

  const isOwn = currentUid !== null && currentUid === post.authorUid;

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    if (post.mediaUrl) {
      setResolvedMediaUrl(post.mediaUrl);
      setMediaMissing(false);
      return;
    }

    if (post.hasLocalMedia) {
      void loadLocalVideoObjectUrl(post.id).then((url) => {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (url) {
          objectUrl = url;
          setResolvedMediaUrl(url);
          setMediaMissing(false);
        } else {
          setMediaMissing(true);
        }
      });
    }

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [post.id, post.mediaUrl, post.hasLocalMedia]);

  return (
    <article className="bobble-surface hover:border-blue-400/50 dark:hover:border-sky-400/45 overflow-hidden group transition-all">
      {/* Author Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 pt-4 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <Avatar
            user={author}
            size="md"
            onClick={() => onOpenProfile(author.uid)}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenProfile(author.uid)}
                className="font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-sky-400 transition-colors truncate text-sm sm:text-base"
              >
                {author.displayName}
              </button>
              {author.verified && (
                <CheckCircle2 className="w-4 h-4 text-sky-500 dark:text-sky-400 fill-sky-500/15 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 flex-wrap">
              <span className="truncate">@{author.username}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] shrink-0">{post.createdAtLabel}</span>
              {post.isAiGenerated && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-violet-300 font-medium">
                    <Sparkles className="w-3 h-3" />
                    AI Studio
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isOwn ? (
            <button
              type="button"
              onClick={() => onToggleFollow(author.uid)}
              className={`bobble-btn min-h-[34px] px-4 py-1 rounded-full text-xs font-semibold border whitespace-nowrap shrink-0 ${
                isFollowing
                  ? 'bg-indigo-50/90 dark:bg-[#111C3D]/90 text-slate-700 dark:text-slate-200 hover:bg-indigo-100 dark:hover:bg-[#182756] border-indigo-200 dark:border-sky-400/25'
                  : 'neon-cta text-white border-transparent'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDeletePost(post)}
              title="Delete post"
              className="bobble-btn p-2 rounded-full text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10"
              aria-label="Delete post"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Optional Film Context */}
      {post.filmTitle && (
        <div className="px-4 sm:px-5 pb-2.5 flex items-center gap-2 text-xs text-blue-600 dark:text-sky-300">
          <Clapperboard className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate font-medium">{post.filmTitle}</span>
        </div>
      )}

      {/* Media Viewport */}
      {post.mediaType !== 'text' && (
        <div className="px-4 sm:px-5 pb-3.5">
          {post.mediaType === 'video' ? (
            resolvedMediaUrl && !mediaMissing ? (
              <div className="rounded-2xl overflow-hidden border border-indigo-200/80 dark:border-sky-400/20 bg-black shadow-lg shadow-blue-950/20">
                <video
                  src={resolvedMediaUrl}
                  controls
                  playsInline
                  poster={post.posterUrl || undefined}
                  className="w-full max-h-[460px] object-contain bg-black"
                />
              </div>
            ) : (
              <div className="bobble-subcard p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Local video stored on uploader&apos;s browser device.
              </div>
            )
          ) : resolvedMediaUrl && !mediaMissing && !imgError ? (
            <div className="rounded-2xl overflow-hidden border border-indigo-200/80 dark:border-sky-400/20 bg-slate-950 shadow-lg shadow-blue-950/20">
              <img
                src={resolvedMediaUrl}
                alt={post.filmTitle || 'Community photo'}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full max-h-[480px] object-cover group-hover:scale-[1.01] transition-transform duration-500"
                loading="lazy"
              />
            </div>
          ) : (
            <div className="bobble-subcard p-8 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
              <ImageIcon className="w-7 h-7 text-blue-500 dark:text-sky-400/60" />
              <p className="text-xs">
                {mediaMissing
                  ? "Local photo stored on uploader's device."
                  : 'Photo preview unavailable.'}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Caption */}
      <div className="px-4 sm:px-5 pb-4">
        <ReviewTextWithTags text={post.caption} onTagClick={onTagClick} />
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between px-3 sm:px-4 py-2.5 border-t border-indigo-100/80 dark:border-sky-400/12 bg-indigo-50/35 dark:bg-[#060B1C]/45">
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            className={`bobble-btn min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium ${
              isLiked
                ? 'text-rose-500 dark:text-rose-400 bg-rose-500/10'
                : 'text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]'
            }`}
            aria-label="Like post"
          >
            <Heart
              className={`w-4 h-4 transition-transform ${
                isLiked ? 'fill-rose-500 text-rose-500 scale-110' : ''
              }`}
            />
            <span className="font-mono text-xs tabular-nums">{post.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post.id)}
            className="bobble-btn min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
            aria-label="Open post comments"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono text-xs tabular-nums">{post.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(post)}
            className="bobble-btn min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
            aria-label="Share post"
          >
            <Share2 className="w-4 h-4" />
            <span className="font-mono text-xs tabular-nums">{post.sharesCount}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {!isOwn && onReportPost && (
            <button
              type="button"
              onClick={() => onReportPost(post)}
              className="bobble-btn min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-slate-400 hover:text-amber-500 dark:hover:text-amber-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
              aria-label="Report post"
              title="Report post"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(post)}
              className={`bobble-btn min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full ${
                isBookmarked
                  ? 'text-blue-600 dark:text-sky-300 bg-blue-500/15 dark:bg-blue-600/25'
                  : 'text-slate-400 hover:text-blue-600 dark:hover:text-sky-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]'
              }`}
              aria-label={isBookmarked ? 'Remove saved post' : 'Save post'}
              title={isBookmarked ? 'Saved' : 'Save post'}
            >
              <Bookmark
                className={`w-4 h-4 ${isBookmarked ? 'fill-blue-600 dark:fill-sky-400' : ''}`}
              />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
