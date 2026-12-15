import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Calendar,
  CheckCircle2,
  Clapperboard,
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
    <article className="bobble-surface hover:border-blue-400/50 dark:hover:border-sky-400/45 overflow-hidden transition-all">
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
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="truncate">@{author.username}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-[11px] shrink-0">{review.createdAtLabel}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isOwn ? (
            <>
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
              {onReportReview && (
                <button
                  type="button"
                  onClick={() => onReportReview(review)}
                  className="bobble-btn min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-slate-400 hover:text-amber-500 dark:hover:text-amber-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
                  aria-label="Report review"
                  title="Report review"
                >
                  <Flag className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDeleteReview(review.id)}
              title="Delete review"
              className="bobble-btn p-2 rounded-full text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10"
              aria-label="Delete review"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Film Poster + Review Summary */}
      <div className="px-4 sm:px-5 pb-3.5">
        <div className="flex gap-3.5 sm:gap-4 items-start">
          <button
            type="button"
            onClick={() => onOpenFilm(review.filmId)}
            className="w-24 sm:w-28 aspect-square sm:aspect-[3/4] rounded-2xl overflow-hidden border border-indigo-200 dark:border-sky-400/30 shrink-0 group shadow-lg shadow-blue-950/25 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <FilmPosterImage
              posterUrl={review.posterUrl}
              title={review.filmTitle}
              director={review.filmDirector}
              year={review.filmYear}
              className="w-full h-full group-hover:scale-105 transition-transform duration-300"
            />
          </button>

          <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
            <div>
              <button
                type="button"
                onClick={() => onOpenFilm(review.filmId)}
                className="text-left font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-sky-400 transition-colors leading-snug line-clamp-1"
              >
                {review.filmTitle}
              </button>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Calendar className="w-3 h-3 text-slate-400 dark:text-slate-500" />
                  {review.filmYear}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">|</span>
                <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 truncate max-w-[160px] sm:max-w-none">
                  <Clapperboard className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                  <span className="truncate">Dir: {review.filmDirector}</span>
                </span>
                {review.watchFormat && (
                  <span className="px-2 py-0.5 rounded-md bg-indigo-100/80 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 border border-indigo-200/80 dark:border-indigo-400/25 text-[10px] font-semibold tracking-wide">
                    {review.watchFormat}
                  </span>
                )}
              </div>
            </div>

            {review.hasSpoilers && !spoilerRevealed ? (
              <div className="rounded-xl border border-indigo-200 dark:border-sky-400/25 bg-indigo-50/70 dark:bg-[#080F24]/90 p-3 flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-blue-600 dark:text-sky-400 uppercase tracking-wider">
                    Spoiler Warning
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    Contains key plot reveals.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSpoilerRevealed(true)}
                  className="bobble-btn shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 bg-white dark:bg-[#132048] text-xs font-semibold text-slate-900 dark:text-white border border-indigo-200 dark:border-sky-400/25"
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                  Reveal
                </button>
              </div>
            ) : (
              <div className="text-sm text-slate-600 dark:text-slate-300 line-clamp-3">
                <ReviewTextWithTags text={review.reviewText} onTagClick={onTagClick} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Footer with Read More CTA */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-t border-indigo-100/80 dark:border-sky-400/12 bg-indigo-50/35 dark:bg-[#060B1C]/45">
        <div className="flex items-center gap-0.5 sm:gap-1.5">
          <button
            type="button"
            onClick={() => onToggleLike(review)}
            className={`bobble-btn min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium ${
              isLiked
                ? 'text-rose-500 dark:text-rose-400 bg-rose-500/10'
                : 'text-slate-500 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]'
            }`}
            aria-label="Like review"
          >
            <Heart
              className={`w-4 h-4 transition-transform ${
                isLiked ? 'fill-rose-500 text-rose-500 scale-110' : ''
              }`}
            />
            <span className="font-mono text-xs tabular-nums">{review.likesCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenComments(review.id)}
            className="bobble-btn min-h-[38px] flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
            aria-label="Open discussion comments"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono text-xs tabular-nums">{review.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(review)}
            className="bobble-btn min-h-[38px] flex items-center gap-1 px-2.5 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
            aria-label="Share review link"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleBookmark(review)}
            className={`bobble-btn min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full ${
              isBookmarked
                ? 'text-blue-600 dark:text-sky-300 bg-blue-500/15 dark:bg-blue-600/25'
                : 'text-slate-400 hover:text-blue-600 dark:hover:text-sky-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]'
            }`}
            aria-label={isBookmarked ? 'Remove saved review' : 'Save review'}
          >
            <Bookmark
              className={`w-4 h-4 ${isBookmarked ? 'fill-blue-600 dark:fill-sky-400' : ''}`}
            />
          </button>

          <button
            type="button"
            onClick={() => onOpenFilm(review.filmId)}
            className="bobble-btn neon-cta min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Read More</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}

