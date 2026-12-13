import { useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Eye,
  Flag,
  Heart,
  MessageCircle,
  Share2,
  Trash2,
} from 'lucide-react';
import type { CinephileProfile, FilmReview } from '../types/cinema';
import {
  Avatar,
  FilmPosterImage,
  ReviewTextWithTags,
  StarRatingDisplay,
} from './CinemaPrimitives';

interface ReviewCardProps {
  review: FilmReview;
  author: CinephileProfile;
  currentUid: string | null;
  isFollowing: boolean;
  isLiked: boolean;
  isBookmarked: boolean;
  onToggleFollow: (targetUid: string) => void;
  onToggleLike: (review: FilmReview) => void;
  onToggleBookmark: (review: FilmReview) => void;
  onOpenComments: (reviewId: string) => void;
  onOpenFilm: (filmId: string) => void;
  onShare: (review: FilmReview) => void;
  onOpenProfile: (uid: string) => void;
  onTagClick: (tag: string) => void;
  onDeleteReview: (reviewId: string) => void;
  onReportReview?: (review: FilmReview) => void;
}

export function ReviewCard({
  review,
  author,
  currentUid,
  isFollowing,
  isLiked,
  isBookmarked,
  onToggleFollow,
  onToggleLike,
  onToggleBookmark,
  onOpenComments,
  onOpenFilm,
  onShare,
  onOpenProfile,
  onTagClick,
  onDeleteReview,
  onReportReview,
}: ReviewCardProps) {
  const [spoilerRevealed, setSpoilerRevealed] = useState(false);
  const isOwn = currentUid !== null && currentUid === review.authorUid;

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
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="truncate">@{author.username}</span>
              <span>·</span>
              <span className="font-mono text-[11px] shrink-0">{review.createdAtLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!isOwn ? (
            <button
              type="button"
              onClick={() => onToggleFollow(author.uid)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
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
              onClick={() => onDeleteReview(review.id)}
              title="Delete review"
              className="p-2 rounded-lg text-slate-500 hover:text-sky-300 hover:bg-blue-500/15 transition-colors"
              aria-label="Delete review"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Film Feature Block */}
      <div className="px-4 pb-3">
        <div className="flex flex-col sm:flex-row gap-4 bg-[#050914]/80 border border-[#1C2B4F]/90 rounded-xl p-3.5">
          <button
            type="button"
            onClick={() => onOpenFilm(review.filmId)}
            className="w-24 sm:w-28 aspect-[3/4] rounded-lg overflow-hidden border border-[#1C2B4F] shrink-0 group self-start focus:outline-none focus:ring-2 focus:ring-sky-400"
          >
            <FilmPosterImage
              posterUrl={review.posterUrl}
              title={review.filmTitle}
              director={review.filmDirector}
              year={review.filmYear}
              className="w-full h-full group-hover:scale-105 transition-transform duration-300"
            />
          </button>

          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenFilm(review.filmId)}
                  className="text-left font-display text-lg sm:text-xl font-semibold text-white hover:text-sky-400 transition-colors leading-snug"
                >
                  {review.filmTitle}
                </button>
                <StarRatingDisplay rating={review.rating} size="sm" />
              </div>

              {/* Unboxed middot metadata (Zero-Pill Discipline) */}
              <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
                {review.filmYear}
                <span className="mx-1.5 text-slate-600">·</span>
                <span className="font-sans text-slate-300">Dir. {review.filmDirector}</span>
                {review.watchFormat && (
                  <>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span className="font-sans text-sky-300/80">{review.watchFormat}</span>
                  </>
                )}
              </p>
            </div>

            {/* Review Copy with Optional Spoiler Guard */}
            {review.hasSpoilers && !spoilerRevealed ? (
              <div className="relative rounded-lg border border-[#1C2B4F] bg-[#0B1224]/95 p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-sky-400 uppercase tracking-wider">
                    Spoiler Warning
                  </p>
                  <p className="text-xs text-slate-400">
                    This review discusses key plot reveals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSpoilerRevealed(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111C38] hover:bg-[#17264D] text-xs font-semibold text-white border border-[#1C2B4F] transition-colors"
                >
                  <Eye className="w-3.5 h-3.5 text-sky-400" />
                  Reveal
                </button>
              </div>
            ) : (
              <ReviewTextWithTags text={review.reviewText} onTagClick={onTagClick} />
            )}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex items-center justify-between px-3 py-2.5 border-t border-[#1C2B4F]/80">
        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => onToggleLike(review)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              isLiked
                ? 'text-sky-400 bg-blue-600/20 hover:bg-blue-600/30'
                : 'text-slate-400 hover:text-sky-400 hover:bg-[#111C38]'
            }`}
            aria-label="Like review"
          >
            <Heart
              className={`w-4 h-4 ${isLiked ? 'fill-sky-400 text-sky-400' : ''}`}
            />
            <span className="font-mono text-xs tabular-nums">{review.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(review.id)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-[#111C38] transition-colors"
            aria-label="Open discussion comments"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono text-xs tabular-nums">{review.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(review)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-[#111C38] transition-colors"
            aria-label="Share review link"
          >
            <Share2 className="w-4 h-4" />
            <span className="hidden sm:inline text-xs">Share</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {!isOwn && onReportReview && (
            <button
              type="button"
              onClick={() => onReportReview(review)}
              className="bobble-btn p-2 text-slate-500 hover:text-amber-300 hover:bg-[#111C38] transition-colors"
              aria-label="Report review"
              title="Report"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleBookmark(review)}
            className={`bobble-btn p-2 transition-colors ${
              isBookmarked
                ? 'text-sky-400 bg-blue-600/20 hover:bg-blue-600/30'
                : 'text-slate-400 hover:text-sky-400 hover:bg-[#111C38]'
            }`}
            aria-label={isBookmarked ? 'Remove saved review' : 'Save review'}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-sky-400' : ''}`} />
          </button>
        </div>
      </div>
    </article>
  );
}
