import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clapperboard,
  Film as FilmIcon,
  LogOut,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { TRENDING_FILM_TAGS, WATCH_FORMATS } from '../data/cinemaCatalog';
import type {
  CinephileProfile,
  Film,
  FilmReview,
  ReviewComment,
} from '../types/cinema';
import {
  Avatar,
  FilmPosterImage,
  StarRatingDisplay,
  StarRatingPicker,
} from './CinemaPrimitives';

// --- Discussion / Comment Drawer ---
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-[#121826] border border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-rose-500" />
            <h3 className="font-semibold text-white">
              Film Discussion{' '}
              <span className="font-mono text-xs text-slate-400 font-normal tabular-nums">
                ({comments.length})
              </span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close discussion"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Review Preview */}
        <div className="px-5 py-3 bg-[#0B0F17]/75 border-b border-slate-800/80 flex items-center gap-3">
          <div className="w-11 aspect-[3/4] rounded-md overflow-hidden border border-slate-800 shrink-0">
            <FilmPosterImage
              posterUrl={review.posterUrl}
              title={review.filmTitle}
              className="w-full h-full"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display text-sm font-semibold text-white truncate">
                {review.filmTitle}
              </p>
              <StarRatingDisplay rating={review.rating} size="xs" showNumeric={false} />
            </div>
            <p className="text-xs text-rose-400 mt-0.5">
              @{author?.username || 'member'}
            </p>
            <p className="text-xs text-slate-300 line-clamp-2 mt-0.5">
              {review.reviewText}
            </p>
          </div>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {comments.length === 0 ? (
            <div className="text-center py-10 space-y-2">
              <MessageCircle className="w-10 h-10 text-slate-700 mx-auto" />
              <p className="text-sm font-medium text-slate-300">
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
                  <div className="flex-1 min-w-0 bg-[#0B0F17]/80 border border-slate-800 rounded-xl px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProfile(commenter.uid);
                        }}
                        className="text-xs font-semibold text-white hover:text-rose-400 transition-colors truncate"
                      >
                        {commenter.displayName}{' '}
                        <span className="text-slate-400 font-normal">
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
                            className="text-slate-500 hover:text-rose-400 transition-colors"
                            aria-label="Delete comment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-200 mt-1 break-words">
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
            className="p-4 border-t border-slate-800 bg-[#121826] flex items-center gap-2.5"
          >
            <Avatar user={currentProfile} size="sm" />
            <input
              ref={inputRef}
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={600}
              placeholder="Add to the discussion..."
              className="flex-1 bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-4 py-2 text-sm text-white placeholder-slate-500"
            />
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="p-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors"
              aria-label="Send comment"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <div className="p-4 border-t border-slate-800 bg-[#0B0F17]/70 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              Sign in with Google to join the discussion.
            </p>
            <button
              type="button"
              onClick={onRequestAuth}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
            >
              Sign In
            </button>
          </div>
        )}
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

  const [rating, setRating] = useState<number>(4);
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
            synopsis: `Logged by the ReelFrame community (${parsedYear}).`,
          },
          rating,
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
        rating,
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-[#121826] border border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Clapperboard className="w-5 h-5 text-rose-500" />
            <h3 className="font-display text-lg font-semibold text-white">
              Log & Review Film
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close composer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {/* Film Source Switcher */}
          <div className="grid grid-cols-2 p-1 bg-[#0B0F17] rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => setMode('catalog')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'catalog'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Select Catalog Film
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'custom'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Add Another Film
            </button>
          </div>

          {mode === 'catalog' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400">
                Film
              </label>
              <select
                value={selectedFilmId}
                onChange={(e) => setSelectedFilmId(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white"
              >
                {films.map((film) => (
                  <option key={film.id} value={film.id}>
                    {film.title} ({film.year}) — {film.director}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0B0F17]/60 border border-slate-800 rounded-xl p-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Film Title
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  maxLength={140}
                  placeholder="e.g., In the Mood for Love"
                  className="w-full bg-[#121826] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Director
                </label>
                <input
                  type="text"
                  value={customDirector}
                  onChange={(e) => setCustomDirector(e.target.value)}
                  maxLength={100}
                  placeholder="e.g., Wong Kar-wai"
                  className="w-full bg-[#121826] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Year
                  </label>
                  <input
                    type="number"
                    min={1888}
                    max={2035}
                    value={customYear}
                    onChange={(e) => setCustomYear(e.target.value)}
                    className="w-full bg-[#121826] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1">
                    Runtime (m)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={customRuntime}
                    onChange={(e) => setCustomRuntime(e.target.value)}
                    className="w-full bg-[#121826] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-white font-mono"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Primary Genre
                </label>
                <input
                  type="text"
                  value={customGenre}
                  onChange={(e) => setCustomGenre(e.target.value)}
                  maxLength={40}
                  placeholder="Drama, Sci-Fi, Noir..."
                  className="w-full bg-[#121826] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-lg px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
          )}

          {/* 1-5 Whole-Star Rating Picker */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-400">
              Your Rating (1–5 Stars)
            </label>
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl px-3.5 py-2.5">
              <StarRatingPicker value={rating} onChange={setRating} />
            </div>
          </div>

          {/* Watch Format + Spoiler Toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Screening Format
              </label>
              <select
                value={watchFormat}
                onChange={(e) => setWatchFormat(e.target.value)}
                className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white"
              >
                {WATCH_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-[#0B0F17] border border-slate-800 cursor-pointer hover:border-slate-700">
              <input
                type="checkbox"
                checked={hasSpoilers}
                onChange={(e) => setHasSpoilers(e.target.checked)}
                className="accent-rose-600 w-4 h-4 rounded"
              />
              <span className="text-xs font-medium text-slate-300 inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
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
              className="w-full bg-[#0B0F17] border border-slate-800 focus:border-rose-500 focus:outline-none rounded-xl p-3.5 text-sm text-white placeholder-slate-500 resize-none"
            />
            <div className="flex justify-between items-center mt-1 text-[11px] text-slate-500">
              <span>Whole-star rating + critique</span>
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
                className="px-2.5 py-1 rounded-lg bg-[#0B0F17] hover:bg-rose-500/15 border border-slate-800 hover:border-rose-500/30 text-xs text-slate-300 hover:text-rose-300 transition-colors"
              >
                #{tag}
              </button>
            ))}
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !reviewText.trim()}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white shadow-lg shadow-rose-900/30 transition-colors"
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#121826] border border-slate-800 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <h3 className="font-display text-lg font-semibold text-white">
            Edit Cinephile Profile
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close edit profile"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Display Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={30}
                required
                className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={240}
              className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white resize-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                City / Theater
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                maxLength={60}
                placeholder="e.g., Paris, FR"
                className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Favorite Director
              </label>
              <input
                type="text"
                value={favoriteDirector}
                onChange={(e) => setFavoriteDirector(e.target.value)}
                maxLength={80}
                placeholder="e.g., Akira Kurosawa"
                className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1">
              Four Favorites (comma separated)
            </label>
            <input
              type="text"
              value={favoriteFilmsText}
              onChange={(e) => setFavoriteFilmsText(e.target.value)}
              placeholder="Chungking Express, Stalker, Sunset Blvd, Amélie"
              className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3 py-2 text-sm text-white"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white transition-colors"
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
  const [bio, setBio] = useState('Tracking 35mm screenings, midnight double features, and film craft.');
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0F17]/90 backdrop-blur-md p-4"
      onClick={() => {
        if (!needsOnboarding) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-[#121826] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-600 flex items-center justify-center shadow-lg shadow-rose-900/40">
                <FilmIcon className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  ReelFrame
                </h2>
                <p className="text-xs text-slate-400">
                  {needsOnboarding
                    ? 'Finish setting up your cinephile handle'
                    : 'Sign in to review, rate, and curate watchlists'}
                </p>
              </div>
            </div>
            {!needsOnboarding && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {needsOnboarding ? (
            <form onSubmit={handleOnboardingSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={60}
                  required
                  className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Username
                </label>
                <div className="relative">
                  <span className="text-slate-500 text-sm absolute left-3.5 top-1/2 -translate-y-1/2 font-mono">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    maxLength={30}
                    required
                    className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl pl-8 pr-3.5 py-2.5 text-sm text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Favorite Director (optional)
                </label>
                <input
                  type="text"
                  value={favoriteDirector}
                  onChange={(e) => setFavoriteDirector(e.target.value)}
                  maxLength={80}
                  placeholder="e.g., Céline Sciamma"
                  className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Short Bio
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  className="w-full bg-[#0B0F17] border border-slate-700 focus:border-rose-500 focus:outline-none rounded-xl px-3.5 py-2 text-sm text-white resize-none"
                />
              </div>

              {error && <p className="text-xs text-rose-400">{error}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-semibold text-sm transition-colors"
              >
                {busy ? 'Creating Profile...' : 'Enter Screening Room'}
              </button>
            </form>
          ) : isSignedIn ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-300">
                You are currently signed in to ReelFrame.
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
                className="w-full py-2.5 px-4 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 text-rose-400 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed">
                Sign in with your Google account to rate films, publish reviews, maintain your watchlist, and join discussions.
              </p>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleClick}
                className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors shadow"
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

              {error && <p className="text-xs text-rose-400">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
