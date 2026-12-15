import { BookmarkCheck, BookmarkPlus, MessageCircle, PenLine, X } from 'lucide-react';
import type { CinephileProfile, Film, FilmReview } from '../types/cinema';
import { Avatar, FilmPosterImage } from './CinemaPrimitives';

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl bobble-surface rounded-t-3xl sm:rounded-[28px] max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <p className="font-mono text-xs uppercase tracking-wider text-blue-600 dark:text-sky-400 font-semibold">
            Film Dossier · {film.year}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100/70 dark:hover:bg-[#111C38] transition-colors"
            aria-label="Close film detail"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          {/* Top Hero Split */}
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="w-36 sm:w-44 aspect-[3/4] rounded-2xl overflow-hidden border border-indigo-200 dark:border-sky-400/25 shrink-0 shadow-xl mx-auto sm:mx-0">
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
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                  {film.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                  Directed by{' '}
                  <span className="text-slate-900 dark:text-slate-200 font-medium">
                    {film.director}
                  </span>
                  <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                  <span className="font-mono tabular-nums">{film.year}</span>
                  <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                  <span className="font-mono tabular-nums">{film.runtimeMins} min</span>
                  <span className="mx-1.5 text-slate-400 dark:text-slate-600">·</span>
                  <span>{film.genres.join(' / ')}</span>
                </p>
              </div>

              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {film.synopsis}
              </p>

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onWriteReview(film)}
                  className="bobble-btn neon-cta min-h-[44px] px-4 py-2.5 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <PenLine className="w-4 h-4" />
                  Write Review
                </button>
                <button
                  type="button"
                  onClick={() => onToggleWatchlist(film)}
                  className={`bobble-btn min-h-[44px] px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 border ${
                    isInWatchlist
                      ? 'bg-blue-500/15 text-blue-700 dark:text-sky-300 border-blue-500/40 dark:border-sky-400/40'
                      : 'bg-white/90 dark:bg-[#050914] text-slate-700 dark:text-slate-200 border-indigo-200 dark:border-sky-400/20 hover:border-blue-500 dark:hover:border-sky-400/50'
                  }`}
                >
                  {isInWatchlist ? (
                    <>
                      <BookmarkCheck className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                      In Watchlist
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                      Add to Watchlist
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Reviews List for Film */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Member Reviews ({filmReviews.length})
            </h3>
            {filmReviews.length === 0 ? (
              <div className="bobble-subcard p-6 text-center space-y-2">
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  No reviews logged for this title yet.
                </p>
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
                    <div key={review.id} className="bobble-subcard p-4 space-y-2.5">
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
                            <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-sky-400 truncate transition-colors">
                              {author.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              @{author.username} · {review.createdAtLabel}
                            </p>
                          </div>
                        </div>
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {review.reviewText}
                      </p>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => onOpenComments(review.id)}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 transition-colors"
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
