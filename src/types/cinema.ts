export interface CinephileProfile {
  uid: string;
  displayName: string;
  username: string;
  bio: string;
  location?: string;
  favoriteDirector?: string;
  favoriteFilms?: string[];
  avatarUrl?: string;
  avatarGradient?: string;
  followersCount: number;
  followingCount: number;
  verified: boolean;
  isEditorial?: boolean;
}

export interface Film {
  id: string;
  title: string;
  year: number;
  director: string;
  runtimeMins: number;
  genres: string[];
  synopsis: string;
  posterUrl: string;
  featuredTag?: string;
  createdByUid?: string;
}

export interface ReviewComment {
  id: string;
  reviewId: string;
  authorUid: string;
  text: string;
  createdAtLabel: string;
  createdAtMs: number;
}

export interface FilmReview {
  id: string;
  authorUid: string;
  filmId: string;
  filmTitle: string;
  filmYear: number;
  filmDirector: string;
  posterUrl: string;
  rating: number; // Integer 1..5 whole stars
  hasSpoilers: boolean;
  watchFormat?: string;
  reviewText: string;
  tags: string[];
  likesCount: number;
  commentsCount: number;
  createdAtLabel: string;
  createdAtMs: number;
  isEditorial?: boolean;
}

export interface WatchlistEntry {
  filmId: string;
  filmTitle: string;
  filmYear: number;
  filmDirector: string;
  posterUrl: string;
  addedAtMs: number;
}

export interface CineNotification {
  id: string;
  recipientUid: string;
  actorUid: string;
  type: 'like' | 'comment' | 'follow';
  reviewId?: string;
  message: string;
  read: boolean;
  createdAtLabel: string;
  createdAtMs: number;
}

export interface CinemaVideo {
  id: string;
  authorUid: string;
  title: string;
  filmTitle: string;
  director: string;
  caption: string;
  tags: string[];
  videoUrl: string;
  posterUrl: string;
  hasLocalBlob: boolean;
  durationSec: number;
  aspectLabel: string;
  likesCount: number;
  commentsCount: number;
  createdAtLabel: string;
  createdAtMs: number;
  isEditorial?: boolean;
}

export interface VideoComment {
  id: string;
  videoId: string;
  authorUid: string;
  text: string;
  createdAtLabel: string;
  createdAtMs: number;
}

