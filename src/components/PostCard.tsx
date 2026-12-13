import { useEffect, useState } from 'react';
import {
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
  onToggleFollow: (targetUid: string) => void;
  onToggleLike: (post: SocialPost) => void;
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
  onToggleFollow,
  onToggleLike,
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
    <article className="bobble-surface hover:border-sky-400/40 overflow-hidden transition-colors">
      {/* Author Header */}
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3">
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
                className="font-semibold text-white hover:text-sky-400 transition-colors truncate text-sm sm:text-base"
              >
                {author.displayName}
              </button>
              {author.verified && (
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
              <span className="truncate">@{author.username}</span>
              <span>·</span>
              <span className="font-mono text-[11px] shrink-0">{post.createdAtLabel}</span>
              {post.isAiGenerated && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                    <Sparkles className="w-3 h-3" />
                    AI Studio
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isOwn ? (
            <button
              type="button"
              onClick={() => onToggleFollow(author.uid)}
              className={`bobble-btn px-3 py-1.5 text-xs font-semibold border whitespace-nowrap shrink-0 ${
                isFollowing
                  ? 'bg-[#111C38] text-slate-300 hover:bg-[#16254A] border-[#1C2B4F]'
                  : 'bg-blue-600/20 text-sky-300 hover:bg-blue-600 hover:text-white border-sky-400/35'
              }`}
            >
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDeletePost(post)}
              title="Delete post"
              className="bobble-btn p-2 text-slate-500 hover:text-sky-300 hover:bg-blue-500/15"
              aria-label="Delete post"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Optional Film Context */}
      {post.filmTitle && (
        <div className="px-4 pb-2 flex items-center gap-2 text-xs text-sky-300/90">
          <Clapperboard className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate font-medium">{post.filmTitle}</span>
        </div>
      )}

      {/* Media Viewport */}
      {post.mediaType !== 'text' && (
        <div className="px-4 pb-3">
          {post.mediaType === 'video' ? (
            resolvedMediaUrl && !mediaMissing ? (
              <div className="rounded-2xl overflow-hidden border border-[#1C2B4F] bg-black">
                <video
                  src={resolvedMediaUrl}
                  controls
                  playsInline
                  poster={post.posterUrl || undefined}
                  className="w-full max-h-[440px] object-contain bg-black"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-[#1C2B4F] bg-[#050914] p-6 text-center text-xs text-slate-400">
                Local video stored on uploader&apos;s browser device.
              </div>
            )
          ) : resolvedMediaUrl && !mediaMissing && !imgError ? (
            <div className="rounded-2xl overflow-hidden border border-[#1C2B4F] bg-[#050914]">
              <img
                src={resolvedMediaUrl}
                alt={post.filmTitle || 'Community photo'}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full max-h-[480px] object-cover"
                loading="lazy"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-[#1C2B4F] bg-gradient-to-br from-[#111C38] to-[#050914] p-8 flex flex-col items-center justify-center gap-2 text-slate-400">
              <ImageIcon className="w-7 h-7 text-sky-400/60" />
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
      <div className="px-4 pb-3.5">
        <ReviewTextWithTags text={post.caption} onTagClick={onTagClick} />
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between px-3 py-2.5 border-t border-[#1C2B4F]/80">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleLike(post)}
            className={`bobble-btn flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium ${
              isLiked
                ? 'text-sky-400 bg-blue-600/20 hover:bg-blue-600/30'
                : 'text-slate-400 hover:text-sky-400 hover:bg-[#111C38]'
            }`}
            aria-label="Like post"
          >
            <Heart
              className={`w-4 h-4 ${isLiked ? 'fill-sky-400 text-sky-400' : ''}`}
            />
            <span className="font-mono text-xs tabular-nums">{post.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(post.id)}
            className="bobble-btn flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-[#111C38]"
            aria-label="Open post comments"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono text-xs tabular-nums">{post.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(post)}
            className="bobble-btn flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-[#111C38]"
            aria-label="Share post"
          >
            <Share2 className="w-4 h-4" />
            <span className="font-mono text-xs tabular-nums">{post.sharesCount}</span>
          </button>
        </div>

        {!isOwn && onReportPost && (
          <button
            type="button"
            onClick={() => onReportPost(post)}
            className="bobble-btn p-2 text-slate-500 hover:text-amber-300 hover:bg-[#111C38]"
            aria-label="Report post"
            title="Report post"
          >
            <Flag className="w-4 h-4" />
          </button>
        )}
      </div>
    </article>
  );
}
