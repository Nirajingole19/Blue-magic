import { BookmarkCheck, BookmarkPlus, MessageCircle, PenLine, X } from 'lucide-react';
import type { CinephileProfile, Film, FilmReview } from '../types/cinema';
import { Avatar, FilmPosterImage, StarRatingDisplay } from './CinemaPrimitives';

interface FilmDetailModalProps {
  film: Film | null;
  reviews: FilmReview[];
  profiles: Record<string, CinephileProfile>;
  isInWatchlist: boolean;
  onClose: () => void;
  onToggleWatchlist: (film: Film) => void;
  onWriteReview: (film: Film) => void;
  onOpenComments: (reviewId: string) => void;
  onOpenProfile: (uid: string) => void;
}

export function FilmDetailModal({
  film,
  reviews,
  profiles,
  isInWatchlist,
  onClose,
  onToggleWatchlist,
  onWriteReview,
  onOpenComments,
  onOpenProfile,
}: FilmDetailModalProps) {
  if (!film) return null;

  const filmReviews = reviews.filter((r) => r.filmId === film.id);
  const totalReviews = filmReviews.length;
  const avgRating =
    totalReviews > 0
      ? filmReviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
      : 0;

  const distribution = [5, 4, 3, 2, 1].map((stars) => {
    const count = filmReviews.filter((r) => r.rating === stars).length;
    const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
    return { stars, count, pct };
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bg-[#0B1224] border border-[#1C2B4F] rounded-t-3xl sm:rounded-2xl shadow-2xl shadow-blue-950/60 max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1C2B4F]">
          <p className="font-mono text-xs uppercase tracking-wider text-sky-400">
            Film Dossier · {film.year}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#111C38] transition-colors"
            aria-label="Close film detail"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          {/* Top Hero Split */}
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="w-36 sm:w-44 aspect-[3/4] rounded-xl overflow-hidden border border-[#1C2B4F] shrink-0 shadow-xl mx-auto sm:mx-0">
              <FilmPosterImage
                posterUrl={film.posterUrl}
                title={film.title}
                director={film.director}
                year={film.year}
                className="w-full h-full"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-3.5">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">
                  {film.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
                  Directed by <span className="text-slate-200 font-medium">{film.director}</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="font-mono tabular-nums">{film.year}</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span className="font-mono tabular-nums">{film.runtimeMins} min</span>
                  <span className="mx-1.5 text-slate-600">·</span>
                  <span>{film.genres.join(' / ')}</span>
                </p>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                {film.synopsis}
              </p>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onWriteReview(film)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-sm font-semibold inline-flex items-center gap-2 transition-all shadow-lg shadow-blue-900/40"
                >
                  <PenLine className="w-4 h-4" />
                  Log & Rate Film
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(film)}
                  className={`px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 border transition-colors ${
                    isInWatchlist
                      ? 'bg-blue-600/20 text-sky-300 border-sky-400/40 hover:bg-blue-600/30'
                      : 'bg-[#050914] text-slate-200 border-[#1C2B4F] hover:border-sky-400/50'
                  }`}
                >
                  {isInWatchlist ? (
                    <>
                      <BookmarkCheck className="w-4 h-4 text-sky-400" />
                      In Watchlist
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-4 h-4 text-slate-400" />
                      Add to Watchlist
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Community Rating Breakdown */}
          <div className="bg-[#050914]/80 border border-[#1C2B4F] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div className="text-center sm:text-left space-y-1 sm:border-r sm:border-[#1C2B4F] sm:pr-4">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                Community Score
              </p>
              <div className="flex items-baseline justify-center sm:justify-start gap-2">
                <span className="font-mono text-3xl font-semibold text-white tabular-nums">
                  {totalReviews > 0 ? avgRating.toFixed(1) : '—'}
                </span>
                <span className="font-mono text-xs text-slate-400">/ 5.0</span>
              </div>
              <div className="flex justify-center sm:justify-start">
                <StarRatingDisplay rating={avgRating} size="xs" showNumeric={false} />
              </div>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
              </p>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              {distribution.map((row) => (
                <div key={row.stars} className="flex items-center gap-2.5 text-xs">
                  <span className="font-mono text-slate-400 w-7 tabular-nums">
                    {row.stars}★
                  </span>
                  <div className="flex-1 h-2 bg-[#111C38] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all duration-300"
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 w-8 text-right tabular-nums">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Reviews List for Film */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Member Reviews ({filmReviews.length})
            </h3>
            {filmReviews.length === 0 ? (
              <div className="bg-[#050914]/60 border border-[#1C2B4F] rounded-xl p-6 text-center space-y-2">
                <p className="text-sm text-slate-300">No reviews logged for this title yet.</p>
                <p className="text-xs text-slate-500">
                  Be the first cinephile to rate and open the discussion.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filmReviews.map((review) => {
                  const author = profiles[review.authorUid] || {
                    uid: review.authorUid,
                    displayName: 'Cinephile',
                    username: 'member',
                    bio: '',
                    followersCount: 0,
                    followingCount: 0,
                    verified: false,
                  };
                  return (
                    <div
                      key={review.id}
                      className="bg-[#050914]/70 border border-[#1C2B4F]/90 rounded-xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div
                          onClick={() => {
                            onClose();
                            onOpenProfile(author.uid);
                          }}
                          className="flex items-center gap-2.5 cursor-pointer group min-w-0"
                        >
                          <Avatar user={author} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white group-hover:text-sky-400 truncate transition-colors">
                              {author.displayName}
                            </p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              @{author.username} · {review.createdAtLabel}
                            </p>
                          </div>
                        </div>
                        <StarRatingDisplay rating={review.rating} size="xs" />
                      </div>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {review.reviewText}
                      </p>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenComments(review.id)}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-sky-400 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span className="font-mono tabular-nums">
                            {review.commentsCount}
                          </span>{' '}
                          Discuss
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
