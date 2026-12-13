import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  Check,
  CheckCircle2,
  Clapperboard,
  Compass,
  Edit3,
  Film as FilmIcon,
  Grid,
  Hash,
  Home,
  List,
  LogIn,
  LogOut,
  MapPin,
  PenLine,
  Plus,
  Search,
  Sparkles,
  User,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  CURATED_COMMENTS,
  CURATED_FILMS,
  CURATED_PROFILES,
  CURATED_REVIEWS,
  TRENDING_FILM_TAGS,
} from './data/cinemaCatalog';
import type {
  CineNotification,
  CinephileProfile,
  Film,
  FilmReview,
  ReviewComment,
  WatchlistEntry,
} from './types/cinema';
import {
  Avatar,
  copyToClipboard,
  extractHashtags,
  FilmPosterImage,
  ReviewSkeleton,
  StarRatingDisplay,
} from './components/CinemaPrimitives';
import { ReviewCard } from './components/ReviewCard';
import { FilmDetailModal } from './components/FilmDetailModal';
import {
  AuthModal,
  DiscussionDrawer,
  EditProfileModal,
  LogReviewModal,
} from './components/Modals';

function formatRelativeTime(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function tsToMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function makeSlugId(prefix: string, text: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return `${prefix}_${slug || 'entry'}_${Date.now()}`;
}

export default function App() {
  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [firestoreProfiles, setFirestoreProfiles] = useState<Record<string, CinephileProfile>>({});

  // Catalog, Reviews & Social state
  const [firestoreFilms, setFirestoreFilms] = useState<Film[]>([]);
  const [firestoreReviews, setFirestoreReviews] = useState<FilmReview[]>([]);
  const [editorialReviews, setEditorialReviews] = useState<FilmReview[]>(CURATED_REVIEWS);
  const [editorialComments, setEditorialComments] =
    useState<Record<string, ReviewComment[]>>(CURATED_COMMENTS);
  const [editorialLikes, setEditorialLikes] = useState<Record<string, boolean>>({});
  const [editorialFollows, setEditorialFollows] = useState<Record<string, boolean>>({
    editorial_clara: true,
    editorial_kenji: true,
  });

  // Firestore user-scoped state
  const [firestoreLikes, setFirestoreLikes] = useState<Record<string, boolean>>({});
  const [firestoreFollowing, setFirestoreFollowing] = useState<Record<string, boolean>>({});
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  const [watchlist, setWatchlist] = useState<Record<string, WatchlistEntry>>({});
  const [notifications, setNotifications] = useState<CineNotification[]>([]);
  const [activeComments, setActiveComments] = useState<ReviewComment[]>([]);

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<'home' | 'search' | 'notifications' | 'profile'>('home');
  const [feedMode, setFeedMode] = useState<'following' | 'discover'>('discover');
  const [viewedProfileUid, setViewedProfileUid] = useState<string>('editorial_clara');
  const [profileSection, setProfileSection] = useState<'reviews' | 'watchlist' | 'bookmarks'>('reviews');
  const [profileLayout, setProfileLayout] = useState<'grid' | 'list'>('list');

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'films' | 'people' | 'reviews'>('all');

  // Modals & UI feedback
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [composerInitialFilm, setComposerInitialFilm] = useState<Film | null>(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeFilmId, setActiveFilmId] = useState<string | null>(null);
  const [activeCommentReviewId, setActiveCommentReviewId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Feed loading & pagination
  const [isFeedLoading, setIsFeedLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // --- Auth State Listener ---
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      setAuthReady(true);

      if (!user) {
        setNeedsOnboarding(false);
        return;
      }

      try {
        const profileSnap = await getDoc(doc(db, 'publicProfiles', user.uid));
        if (!profileSnap.exists()) {
          setNeedsOnboarding(true);
          setIsAuthModalOpen(true);
        } else {
          setNeedsOnboarding(false);
          setViewedProfileUid(user.uid);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `publicProfiles/${user.uid}`);
      }
    });
    return unsub;
  }, []);

  // --- Public Bounded Firestore Listeners ---
  useEffect(() => {
    const profilesQuery = query(collection(db, 'publicProfiles'), limit(50));
    const unsubProfiles = onSnapshot(
      profilesQuery,
      (snap) => {
        const next: Record<string, CinephileProfile> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          next[d.id] = {
            uid: data.uid,
            displayName: data.displayName,
            username: data.username,
            bio: data.bio || '',
            location: data.location || '',
            favoriteDirector: data.favoriteDirector || '',
            favoriteFilms: Array.isArray(data.favoriteFilms) ? data.favoriteFilms : [],
            avatarUrl: data.avatarUrl || '',
            avatarGradient: data.avatarGradient || 'from-rose-600 to-slate-700',
            followersCount: typeof data.followersCount === 'number' ? data.followersCount : 0,
            followingCount: typeof data.followingCount === 'number' ? data.followingCount : 0,
            verified: Boolean(data.verified),
          };
        });
        setFirestoreProfiles(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'publicProfiles')
    );

    const filmsQuery = query(collection(db, 'films'), limit(50));
    const unsubFilms = onSnapshot(
      filmsQuery,
      (snap) => {
        const next: Film[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            title: data.title,
            year: data.year,
            director: data.director,
            runtimeMins: data.runtimeMins,
            genres: Array.isArray(data.genres) ? data.genres : ['Drama'],
            synopsis: data.synopsis || '',
            posterUrl: data.posterUrl || '',
            createdByUid: data.createdByUid,
          };
        });
        setFirestoreFilms(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'films')
    );

    const reviewsQuery = query(
      collection(db, 'reviews'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        const next: FilmReview[] = snap.docs.map((d) => {
          const data = d.data();
          const createdMs = tsToMs(data.createdAt);
          return {
            id: d.id,
            authorUid: data.authorUid,
            filmId: data.filmId,
            filmTitle: data.filmTitle,
            filmYear: data.filmYear,
            filmDirector: data.filmDirector,
            posterUrl: data.posterUrl || '',
            rating: data.rating,
            hasSpoilers: Boolean(data.hasSpoilers),
            watchFormat: data.watchFormat || '',
            reviewText: data.reviewText,
            tags: Array.isArray(data.tags) ? data.tags : [],
            likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
            commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
            createdAtLabel: formatRelativeTime(createdMs),
            createdAtMs: createdMs,
            isEditorial: false,
          };
        });
        setFirestoreReviews(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );

    return () => {
      unsubProfiles();
      unsubFilms();
      unsubReviews();
    };
  }, []);

  // --- Authenticated User Listeners ---
  const uid = fbUser?.uid ?? null;

  useEffect(() => {
    if (!authReady || !uid) {
      setWatchlist({});
      setBookmarkedIds({});
      setFirestoreFollowing({});
      setNotifications([]);
      setFirestoreLikes({});
      return;
    }

    const watchlistQ = query(
      collection(db, 'users', uid, 'watchlist'),
      where('uid', '==', uid),
      limit(50)
    );
    const unsubWatchlist = onSnapshot(
      watchlistQ,
      (snap) => {
        const next: Record<string, WatchlistEntry> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          next[data.filmId] = {
            filmId: data.filmId,
            filmTitle: data.filmTitle,
            filmYear: data.filmYear,
            filmDirector: data.filmDirector,
            posterUrl: data.posterUrl || '',
            addedAtMs: tsToMs(data.addedAt),
          };
        });
        setWatchlist(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/watchlist`)
    );

    const bookmarksQ = query(
      collection(db, 'users', uid, 'bookmarks'),
      where('uid', '==', uid),
      limit(50)
    );
    const unsubBookmarks = onSnapshot(
      bookmarksQ,
      (snap) => {
        const next: Record<string, boolean> = {};
        snap.docs.forEach((d) => {
          next[d.data().reviewId] = true;
        });
        setBookmarkedIds(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/bookmarks`)
    );

    const followingQ = query(
      collection(db, 'users', uid, 'following'),
      where('followerUid', '==', uid),
      limit(50)
    );
    const unsubFollowing = onSnapshot(
      followingQ,
      (snap) => {
        const next: Record<string, boolean> = {};
        snap.docs.forEach((d) => {
          next[d.data().targetUid] = true;
        });
        setFirestoreFollowing(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/following`)
    );

    const notifQ = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', uid),
      limit(50)
    );
    const unsubNotif = onSnapshot(
      notifQ,
      (snap) => {
        const next: CineNotification[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ms = tsToMs(data.createdAt);
            return {
              id: d.id,
              recipientUid: data.recipientUid,
              actorUid: data.actorUid,
              type: data.type as 'like' | 'comment' | 'follow',
              reviewId: data.reviewId,
              message: data.message,
              read: Boolean(data.read),
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setNotifications(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubWatchlist();
      unsubBookmarks();
      unsubFollowing();
      unsubNotif();
    };
  }, [authReady, uid]);

  // Check per-review likes for signed-in user on visible Firestore reviews
  useEffect(() => {
    if (!authReady || !uid || firestoreReviews.length === 0) return;
    let cancelled = false;

    const checkLikes = async () => {
      try {
        const checks = await Promise.all(
          firestoreReviews.slice(0, 30).map(async (rev) => {
            const likeSnap = await getDoc(doc(db, 'reviews', rev.id, 'likes', uid));
            return [rev.id, likeSnap.exists()] as const;
          })
        );
        if (!cancelled) {
          setFirestoreLikes(Object.fromEntries(checks));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'reviews/*/likes');
      }
    };

    void checkLikes();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, firestoreReviews]);

  // --- Merged Catalogs & Maps ---
  const allProfiles = useMemo<Record<string, CinephileProfile>>(() => {
    return { ...CURATED_PROFILES, ...firestoreProfiles };
  }, [firestoreProfiles]);

  const currentProfile = useMemo<CinephileProfile | null>(() => {
    if (!uid) return null;
    return allProfiles[uid] || null;
  }, [uid, allProfiles]);

  const allFilms = useMemo<Film[]>(() => {
    const map = new Map<string, Film>();
    CURATED_FILMS.forEach((f) => map.set(f.id, f));
    firestoreFilms.forEach((f) => map.set(f.id, f));
    return Array.from(map.values());
  }, [firestoreFilms]);

  const allReviews = useMemo<FilmReview[]>(() => {
    return [...firestoreReviews, ...editorialReviews].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [firestoreReviews, editorialReviews]);

  const filmStatsMap = useMemo(() => {
    const stats: Record<string, { avg: number; count: number }> = {};
    const buckets: Record<string, number[]> = {};
    allReviews.forEach((r) => {
      if (!buckets[r.filmId]) buckets[r.filmId] = [];
      buckets[r.filmId].push(r.rating);
    });
    Object.entries(buckets).forEach(([filmId, ratings]) => {
      const sum = ratings.reduce((a, b) => a + b, 0);
      stats[filmId] = { avg: sum / ratings.length, count: ratings.length };
    });
    return stats;
  }, [allReviews]);

  // Discussion Drawer Comments Listener
  const activeCommentReview = useMemo(
    () => allReviews.find((r) => r.id === activeCommentReviewId) || null,
    [allReviews, activeCommentReviewId]
  );

  useEffect(() => {
    if (!activeCommentReview) {
      setActiveComments([]);
      return;
    }

    if (activeCommentReview.isEditorial) {
      setActiveComments(editorialComments[activeCommentReview.id] || []);
      return;
    }

    const commentsQ = query(
      collection(db, 'reviews', activeCommentReview.id, 'comments'),
      where('reviewId', '==', activeCommentReview.id),
      limit(50)
    );
    const unsub = onSnapshot(
      commentsQ,
      (snap) => {
        const next: ReviewComment[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ms = tsToMs(data.createdAt);
            return {
              id: d.id,
              reviewId: data.reviewId,
              authorUid: data.authorUid,
              text: data.text,
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setActiveComments(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `reviews/${activeCommentReview.id}/comments`
        )
    );
    return unsub;
  }, [activeCommentReview, editorialComments]);

  // --- Helpers for Auth Requirement ---
  const requireSignedInProfile = useCallback((): boolean => {
    if (!fbUser || needsOnboarding || !currentProfile) {
      setIsAuthModalOpen(true);
      return false;
    }
    return true;
  }, [fbUser, needsOnboarding, currentProfile]);

  const isFollowingUid = useCallback(
    (targetUid: string): boolean => {
      if (CURATED_PROFILES[targetUid]) {
        return Boolean(editorialFollows[targetUid]);
      }
      return Boolean(firestoreFollowing[targetUid]);
    },
    [editorialFollows, firestoreFollowing]
  );

  // --- Auth & Profile Handlers ---
  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
    // onAuthStateChanged handles profile lookup / onboarding check
    const user = auth.currentUser;
    if (user) {
      const snap = await getDoc(doc(db, 'publicProfiles', user.uid));
      if (snap.exists()) {
        setNeedsOnboarding(false);
        setIsAuthModalOpen(false);
        showToast('Signed in to ReelFrame');
      } else {
        setNeedsOnboarding(true);
      }
    }
  };

  const handleCompleteOnboarding = async (payload: {
    displayName: string;
    username: string;
    bio: string;
    favoriteDirector: string;
  }) => {
    const user = auth.currentUser;
    if (!user) return;
    const batch = writeBatch(db);
    const privateRef = doc(db, 'users', user.uid);
    const publicRef = doc(db, 'publicProfiles', user.uid);

    batch.set(privateRef, {
      uid: user.uid,
      email: (user.email || 'member@reelframe.app').slice(0, 254),
      role: 'member',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(publicRef, {
      uid: user.uid,
      displayName: payload.displayName,
      username: payload.username,
      bio: payload.bio,
      location: '',
      favoriteDirector: payload.favoriteDirector,
      favoriteFilms: [],
      avatarUrl: user.photoURL && user.photoURL.length <= 500 ? user.photoURL : '',
      avatarGradient: 'from-rose-600 to-slate-700',
      followersCount: 0,
      followingCount: 0,
      verified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setNeedsOnboarding(false);
      setIsAuthModalOpen(false);
      setViewedProfileUid(user.uid);
      showToast(`Welcome to ReelFrame, @${payload.username}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `publicProfiles/${user.uid}`);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveTab('home');
    setFeedMode('discover');
    showToast('Signed out');
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    username: string;
    bio: string;
    location: string;
    favoriteDirector: string;
    favoriteFilms: string[];
  }) => {
    if (!uid) return;
    const profileRef = doc(db, 'publicProfiles', uid);
    try {
      await updateDoc(profileRef, {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      showToast('Cinephile profile updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${uid}`);
    }
  };

  // --- Social & Review Mutations ---
  const handleToggleFollow = async (targetUid: string) => {
    if (CURATED_PROFILES[targetUid]) {
      const next = !editorialFollows[targetUid];
      setEditorialFollows((prev) => ({ ...prev, [targetUid]: next }));
      const target = CURATED_PROFILES[targetUid];
      showToast(next ? `Following @${target.username}` : `Unfollowed @${target.username}`);
      return;
    }

    if (!requireSignedInProfile() || !uid || !currentProfile) return;
    if (targetUid === uid) return;

    const targetProfile = allProfiles[targetUid];
    if (!targetProfile) return;

    const alreadyFollowing = Boolean(firestoreFollowing[targetUid]);
    const batch = writeBatch(db);
    const edgeRef = doc(db, 'users', uid, 'following', targetUid);
    const myProfileRef = doc(db, 'publicProfiles', uid);
    const targetProfileRef = doc(db, 'publicProfiles', targetUid);

    if (alreadyFollowing) {
      batch.delete(edgeRef);
      batch.update(myProfileRef, {
        followingCount: Math.max(0, currentProfile.followingCount - 1),
        updatedAt: serverTimestamp(),
      });
      batch.update(targetProfileRef, {
        followersCount: Math.max(0, targetProfile.followersCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(edgeRef, {
        followerUid: uid,
        targetUid,
        createdAt: serverTimestamp(),
      });
      batch.update(myProfileRef, {
        followingCount: currentProfile.followingCount + 1,
        updatedAt: serverTimestamp(),
      });
      batch.update(targetProfileRef, {
        followersCount: targetProfile.followersCount + 1,
        updatedAt: serverTimestamp(),
      });
      const notifRef = doc(db, 'notifications', `notif_follow_${uid}_${Date.now()}`);
      batch.set(notifRef, {
        recipientUid: targetUid,
        actorUid: uid,
        type: 'follow',
        message: 'started following your film logs',
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast(
        alreadyFollowing
          ? `Unfollowed @${targetProfile.username}`
          : `Now following @${targetProfile.username}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/following/${targetUid}`);
    }
  };

  const handleToggleLike = async (review: FilmReview) => {
    if (review.isEditorial) {
      const nextLiked = !editorialLikes[review.id];
      setEditorialLikes((prev) => ({ ...prev, [review.id]: nextLiked }));
      setEditorialReviews((prev) =>
        prev.map((r) =>
          r.id === review.id
            ? {
                ...r,
                likesCount: nextLiked ? r.likesCount + 1 : Math.max(0, r.likesCount - 1),
              }
            : r
        )
      );
      return;
    }

    if (!requireSignedInProfile() || !uid) return;
    const alreadyLiked = Boolean(firestoreLikes[review.id]);
    const batch = writeBatch(db);
    const likeRef = doc(db, 'reviews', review.id, 'likes', uid);
    const reviewRef = doc(db, 'reviews', review.id);

    if (alreadyLiked) {
      batch.delete(likeRef);
      batch.update(reviewRef, {
        likesCount: Math.max(0, review.likesCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        uid,
        reviewId: review.id,
        createdAt: serverTimestamp(),
      });
      batch.update(reviewRef, {
        likesCount: review.likesCount + 1,
        updatedAt: serverTimestamp(),
      });
      if (review.authorUid !== uid && !CURATED_PROFILES[review.authorUid]) {
        const notifRef = doc(db, 'notifications', `notif_like_${uid}_${Date.now()}`);
        batch.set(notifRef, {
          recipientUid: review.authorUid,
          actorUid: uid,
          type: 'like',
          reviewId: review.id,
          message: `liked your review of ${review.filmTitle}`.slice(0, 240),
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }

    setFirestoreLikes((prev) => ({ ...prev, [review.id]: !alreadyLiked }));
    try {
      await batch.commit();
    } catch (err) {
      setFirestoreLikes((prev) => ({ ...prev, [review.id]: alreadyLiked }));
      handleFirestoreError(err, OperationType.WRITE, `reviews/${review.id}/likes/${uid}`);
    }
  };

  const handleToggleBookmark = async (review: FilmReview) => {
    if (!requireSignedInProfile() || !uid) return;
    const isSaved = Boolean(bookmarkedIds[review.id]);
    const ref = doc(db, 'users', uid, 'bookmarks', review.id);

    try {
      if (isSaved) {
        await deleteDoc(ref);
        showToast('Removed from Saved Reviews');
      } else {
        const batch = writeBatch(db);
        batch.set(ref, {
          uid,
          reviewId: review.id,
          addedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast('Saved review to your profile');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/bookmarks/${review.id}`);
    }
  };

  const handleToggleWatchlist = async (film: Film) => {
    if (!requireSignedInProfile() || !uid) return;
    const isIn = Boolean(watchlist[film.id]);
    const ref = doc(db, 'users', uid, 'watchlist', film.id);

    try {
      if (isIn) {
        await deleteDoc(ref);
        showToast(`Removed "${film.title}" from Watchlist`);
      } else {
        const batch = writeBatch(db);
        batch.set(ref, {
          uid,
          filmId: film.id,
          filmTitle: film.title.slice(0, 140),
          filmYear: film.year,
          filmDirector: film.director.slice(0, 100),
          posterUrl: film.posterUrl && film.posterUrl.length <= 500 ? film.posterUrl : '',
          addedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast(`Added "${film.title}" to Watchlist`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/watchlist/${film.id}`);
    }
  };

  const handlePublishReview = async (payload: {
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
  }) => {
    if (!requireSignedInProfile() || !uid) return;

    const batch = writeBatch(db);
    let filmObj = payload.selectedFilm;

    if (!filmObj && payload.customFilm) {
      const filmId = makeSlugId('film', payload.customFilm.title);
      filmObj = {
        id: filmId,
        title: payload.customFilm.title,
        year: payload.customFilm.year,
        director: payload.customFilm.director,
        runtimeMins: payload.customFilm.runtimeMins,
        genres: payload.customFilm.genres,
        synopsis: payload.customFilm.synopsis,
        posterUrl: '',
        createdByUid: uid,
      };
      batch.set(doc(db, 'films', filmId), {
        id: filmId,
        title: filmObj.title,
        year: filmObj.year,
        director: filmObj.director,
        runtimeMins: filmObj.runtimeMins,
        genres: filmObj.genres,
        synopsis: filmObj.synopsis,
        posterUrl: '',
        createdByUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (!filmObj) return;

    const reviewId = `rev_${uid.slice(0, 8)}_${Date.now()}`;
    const tags = extractHashtags(payload.reviewText);

    batch.set(doc(db, 'reviews', reviewId), {
      authorUid: uid,
      filmId: filmObj.id,
      filmTitle: filmObj.title.slice(0, 140),
      filmYear: filmObj.year,
      filmDirector: filmObj.director.slice(0, 100),
      posterUrl: filmObj.posterUrl && filmObj.posterUrl.length <= 500 ? filmObj.posterUrl : '',
      rating: payload.rating,
      hasSpoilers: payload.hasSpoilers,
      watchFormat: payload.watchFormat.slice(0, 40),
      reviewText: payload.reviewText.slice(0, 1200),
      tags,
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setActiveTab('home');
      setFeedMode('discover');
      showToast(`Published review for ${filmObj.title}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      showToast('Review deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    }
  };

  const handleAddComment = async (review: FilmReview, text: string) => {
    if (!requireSignedInProfile() || !uid) return;

    if (review.isEditorial) {
      const newComment: ReviewComment = {
        id: `ed_c_${Date.now()}`,
        reviewId: review.id,
        authorUid: uid,
        text,
        createdAtLabel: 'Just now',
        createdAtMs: Date.now(),
      };
      setEditorialComments((prev) => ({
        ...prev,
        [review.id]: [...(prev[review.id] || []), newComment],
      }));
      setEditorialReviews((prev) =>
        prev.map((r) =>
          r.id === review.id ? { ...r, commentsCount: r.commentsCount + 1 } : r
        )
      );
      showToast('Reply added to discussion');
      return;
    }

    const commentId = `c_${uid.slice(0, 8)}_${Date.now()}`;
    const batch = writeBatch(db);
    batch.set(doc(db, 'reviews', review.id, 'comments', commentId), {
      reviewId: review.id,
      authorUid: uid,
      text: text.slice(0, 600),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'reviews', review.id), {
      commentsCount: review.commentsCount + 1,
      updatedAt: serverTimestamp(),
    });

    if (review.authorUid !== uid && !CURATED_PROFILES[review.authorUid]) {
      batch.set(doc(db, 'notifications', `notif_comment_${uid}_${Date.now()}`), {
        recipientUid: review.authorUid,
        actorUid: uid,
        type: 'comment',
        reviewId: review.id,
        message: `commented on your ${review.filmTitle} review`.slice(0, 240),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast('Reply posted');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reviews/${review.id}/comments/${commentId}`);
    }
  };

  const handleDeleteComment = async (review: FilmReview, commentId: string) => {
    if (!uid) return;

    if (review.isEditorial) {
      setEditorialComments((prev) => ({
        ...prev,
        [review.id]: (prev[review.id] || []).filter((c) => c.id !== commentId),
      }));
      setEditorialReviews((prev) =>
        prev.map((r) =>
          r.id === review.id
            ? { ...r, commentsCount: Math.max(0, r.commentsCount - 1) }
            : r
        )
      );
      showToast('Reply deleted');
      return;
    }

    const batch = writeBatch(db);
    batch.delete(doc(db, 'reviews', review.id, 'comments', commentId));
    batch.update(doc(db, 'reviews', review.id), {
      commentsCount: Math.max(0, review.commentsCount - 1),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      showToast('Reply deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${review.id}/comments/${commentId}`);
    }
  };

  const handleShareReview = (review: FilmReview) => {
    const shareUrl = `${window.location.origin}/?review=${review.id}`;
    copyToClipboard(shareUrl).then(() => {
      showToast('Review link copied');
    });
  };

  const markNotificationRead = async (n: CineNotification) => {
    if (!n.read && uid) {
      try {
        await updateDoc(doc(db, 'notifications', n.id), { read: true });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `notifications/${n.id}`);
      }
    }
  };

  const markAllNotificationsRead = async () => {
    if (!uid) return;
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    });
    try {
      await batch.commit();
      showToast('All notifications marked read');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'notifications');
    }
  };

  // --- Feed & Infinite Scroll ---
  const feedReviews = useMemo(() => {
    if (feedMode === 'following') {
      return allReviews.filter(
        (r) =>
          (uid !== null && r.authorUid === uid) ||
          isFollowingUid(r.authorUid)
      );
    }
    return [...allReviews].sort((a, b) => {
      const scoreA = a.likesCount + a.commentsCount * 3 + (a.isEditorial ? 0 : 25);
      const scoreB = b.likesCount + b.commentsCount * 3 + (b.isEditorial ? 0 : 25);
      if (scoreB !== scoreA) return scoreB - scoreA;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [allReviews, feedMode, uid, isFollowingUid]);

  const displayedReviews = feedReviews.slice(0, visibleCount);
  const hasMoreReviews = visibleCount < feedReviews.length;

  const switchFeedMode = (nextMode: 'following' | 'discover') => {
    if (nextMode === feedMode) return;
    setFeedMode(nextMode);
    setVisibleCount(6);
    setIsFeedLoading(true);
    setTimeout(() => setIsFeedLoading(false), 260);
  };

  const handleLoadMore = useCallback(() => {
    if (isLoadingMore || !hasMoreReviews) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleCount((prev) => prev + 4);
      setIsLoadingMore(false);
    }, 350);
  }, [isLoadingMore, hasMoreReviews]);

  useEffect(() => {
    if (activeTab !== 'home' || !hasMoreReviews) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) handleLoadMore();
      },
      { rootMargin: '180px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [activeTab, hasMoreReviews, handleLoadMore]);

  // --- Navigation & Search Helpers ---
  const openProfile = (targetUid: string) => {
    setViewedProfileUid(targetUid);
    setProfileSection('reviews');
    setActiveTab('profile');
  };

  const openHashtagSearch = (tag: string) => {
    setSearchQuery(`#${tag}`);
    setSearchFilter('reviews');
    setActiveTab('search');
  };

  const openComposerForFilm = (film: Film | null = null) => {
    if (!requireSignedInProfile()) return;
    setComposerInitialFilm(film);
    setIsComposerOpen(true);
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const cleanTag = q.startsWith('#') ? q.slice(1) : q;

    const films = allFilms.filter((f) => {
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.director.toLowerCase().includes(q) ||
        String(f.year).includes(q) ||
        f.genres.some((g) => g.toLowerCase().includes(q))
      );
    });

    const people = Object.values(allProfiles).filter((u) => {
      if (u.uid === uid) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(cleanTag) ||
        u.displayName.toLowerCase().includes(cleanTag) ||
        (u.favoriteDirector || '').toLowerCase().includes(cleanTag) ||
        u.bio.toLowerCase().includes(cleanTag)
      );
    });

    const reviews = allReviews.filter((r) => {
      if (!q) return true;
      return (
        r.filmTitle.toLowerCase().includes(q) ||
        r.filmDirector.toLowerCase().includes(q) ||
        r.reviewText.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(cleanTag))
      );
    });

    return { films, people, reviews };
  }, [searchQuery, allFilms, allProfiles, allReviews, uid]);

  // Profile View Data
  const viewedUser = allProfiles[viewedProfileUid] || currentProfile || CURATED_PROFILES.editorial_clara;
  const isViewingOwnProfile = uid !== null && viewedUser.uid === uid;
  const profileReviews = useMemo(
    () => allReviews.filter((r) => r.authorUid === viewedUser.uid),
    [allReviews, viewedUser.uid]
  );
  const bookmarkedReviews = useMemo(
    () => allReviews.filter((r) => Boolean(bookmarkedIds[r.id])),
    [allReviews, bookmarkedIds]
  );
  const watchlistEntries = useMemo(
    () => Object.values(watchlist).sort((a, b) => b.addedAtMs - a.addedAtMs),
    [watchlist]
  );

  const activeProfileReviews =
    isViewingOwnProfile && profileSection === 'bookmarks'
      ? bookmarkedReviews
      : profileReviews;

  const activeFilm = useMemo(
    () => allFilms.find((f) => f.id === activeFilmId) || null,
    [allFilms, activeFilmId]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const suggestedCinephiles = useMemo(
    () =>
      Object.values(allProfiles)
        .filter((u) => u.uid !== uid)
        .slice(0, 4),
    [allProfiles, uid]
  );

  const navItems: {
    id: 'home' | 'search' | 'notifications' | 'profile';
    label: string;
    icon: typeof Home;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Screening Feed', icon: Home },
    { id: 'search', label: 'Films & Search', icon: Search },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  const defaultDisplayName = fbUser?.displayName || 'Cinephile';
  const defaultUsername = (fbUser?.email?.split('@')[0] || fbUser?.displayName || 'cinephile')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 font-sans selection:bg-rose-500/30 selection:text-rose-200">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bg-[#0B0F17] border-r border-slate-800/80 flex-col justify-between p-5 z-30">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-3 px-2 group text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-600 flex items-center justify-center shadow-lg shadow-rose-900/40 group-hover:bg-rose-500 transition-colors">
              <FilmIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="block font-display text-xl font-bold text-white tracking-tight">
                ReelFrame
              </span>
              <span className="block text-[11px] text-rose-400 font-medium">
                Cinephile Society
              </span>
            </div>
          </button>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                activeTab === item.id &&
                (item.id !== 'profile' || isViewingOwnProfile);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'profile') {
                      if (currentProfile) {
                        openProfile(currentProfile.uid);
                      } else {
                        setIsAuthModalOpen(true);
                      }
                    } else {
                      setActiveTab(item.id);
                    }
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors border ${
                    isActive
                      ? 'bg-rose-600/15 text-rose-400 border-rose-500/30'
                      : 'text-slate-300 hover:bg-[#121826] hover:text-white border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-mono font-semibold tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => openComposerForFilm(null)}
            className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-900/30 transition-colors"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            Log & Review Film
          </button>
        </div>

        {/* Account Footer */}
        <div className="pt-4 border-t border-slate-800/80">
          {currentProfile ? (
            <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#121826] transition-colors">
              <Avatar
                user={currentProfile}
                size="sm"
                onClick={() => openProfile(currentProfile.uid)}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">
                  {currentProfile.displayName}
                </p>
                <p className="text-xs text-slate-400 font-mono truncate">
                  @{currentProfile.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                title="Account & Sign Out"
                className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                aria-label="Account options"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="w-full py-2.5 px-3.5 rounded-xl bg-[#121826] hover:bg-[#1A2234] border border-slate-800 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4 text-rose-400" />
              Sign In with Google
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-30 bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-800/80 px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2.5"
        >
          <div className="w-8 h-8 rounded-lg bg-rose-600 flex items-center justify-center">
            <FilmIcon className="w-4 h-4 text-white" />
          </div>
          <span className="font-display font-bold text-lg text-white tracking-tight">
            ReelFrame
          </span>
        </button>

        <button
          type="button"
          onClick={() => setIsAuthModalOpen(true)}
          className="px-3 py-1.5 rounded-lg bg-[#121826] border border-slate-800 text-xs font-semibold text-slate-200 hover:border-rose-500/40 flex items-center gap-1.5"
        >
          <LogIn className="w-3.5 h-3.5 text-rose-400" />
          {currentProfile ? `@${currentProfile.username}` : 'Sign In'}
        </button>
      </header>

      {/* Main Container */}
      <div className="md:pl-64 min-h-screen flex justify-center">
        <div className="w-full max-w-5xl flex gap-8 px-3 sm:px-6 pt-4 pb-24 md:py-6">
          {/* Center Column */}
          <main className="flex-1 max-w-2xl mx-auto w-full min-w-0">
            {/* ==================== HOME FEED ==================== */}
            {activeTab === 'home' && (
              <div className="space-y-4">
                <div className="sticky top-[57px] md:top-0 z-20 bg-[#0B0F17]/95 backdrop-blur-md pb-3 pt-1">
                  <div className="grid grid-cols-2 p-1 bg-[#121826] border border-slate-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className={`py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                        feedMode === 'discover'
                          ? 'bg-rose-600 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Compass className="w-4 h-4" />
                      Discover
                    </button>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('following')}
                      className={`py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                        feedMode === 'following'
                          ? 'bg-rose-600 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      Following
                    </button>
                  </div>
                </div>

                {/* Quick Review Prompt */}
                <button
                  type="button"
                  onClick={() => openComposerForFilm(null)}
                  className="w-full bg-[#121826] hover:bg-[#1A2234] border border-slate-800 hover:border-rose-500/40 rounded-2xl p-3.5 flex items-center gap-3 transition-colors text-left group"
                >
                  <Avatar user={currentProfile} size="sm" />
                  <span className="flex-1 text-sm text-slate-400 group-hover:text-slate-200 truncate">
                    {currentProfile
                      ? `What did you watch tonight, ${currentProfile.displayName.split(' ')[0]}?`
                      : 'Sign in to log a film rating and review...'}
                  </span>
                  <span className="px-3 py-1.5 rounded-lg bg-rose-600/15 text-rose-400 text-xs font-semibold flex items-center gap-1.5 shrink-0">
                    <PenLine className="w-3.5 h-3.5" />
                    Review
                  </span>
                </button>

                {/* Feed Cards */}
                {isFeedLoading ? (
                  <div className="space-y-4">
                    <ReviewSkeleton />
                    <ReviewSkeleton />
                  </div>
                ) : displayedReviews.length === 0 ? (
                  <div className="bg-[#121826] border border-slate-800 rounded-2xl p-10 text-center space-y-3">
                    <Clapperboard className="w-10 h-10 text-slate-600 mx-auto" />
                    <h3 className="font-display text-lg font-semibold text-white">
                      Your Following feed is quiet
                    </h3>
                    <p className="text-sm text-slate-400 max-w-xs mx-auto">
                      Follow film programmers and fellow cinephiles in Discover to see their latest star ratings here.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm transition-colors"
                    >
                      Explore Discover
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {displayedReviews.map((review) => {
                      const author = allProfiles[review.authorUid] || {
                        uid: review.authorUid,
                        displayName: 'Cinephile',
                        username: 'member',
                        bio: '',
                        followersCount: 0,
                        followingCount: 0,
                        verified: false,
                      };
                      const isLiked = review.isEditorial
                        ? Boolean(editorialLikes[review.id])
                        : Boolean(firestoreLikes[review.id]);

                      return (
                        <ReviewCard
                          key={review.id}
                          review={review}
                          author={author}
                          currentUid={uid}
                          isFollowing={isFollowingUid(author.uid)}
                          isLiked={isLiked}
                          isBookmarked={Boolean(bookmarkedIds[review.id])}
                          onToggleFollow={handleToggleFollow}
                          onToggleLike={handleToggleLike}
                          onToggleBookmark={handleToggleBookmark}
                          onOpenComments={setActiveCommentReviewId}
                          onOpenFilm={setActiveFilmId}
                          onShare={handleShareReview}
                          onOpenProfile={openProfile}
                          onTagClick={openHashtagSearch}
                          onDeleteReview={handleDeleteReview}
                        />
                      );
                    })}

                    {hasMoreReviews && (
                      <div ref={loadMoreRef} className="space-y-4 pt-1">
                        {isLoadingMore ? (
                          <ReviewSkeleton />
                        ) : (
                          <button
                            type="button"
                            onClick={handleLoadMore}
                            className="w-full py-3 rounded-xl bg-[#121826] hover:bg-[#1A2234] border border-slate-800 text-sm font-medium text-rose-400 transition-colors"
                          >
                            Load more reviews
                          </button>
                        )}
                      </div>
                    )}

                    {!hasMoreReviews && displayedReviews.length > 0 && (
                      <div className="text-center py-6 text-xs text-slate-500 flex items-center justify-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-rose-500/80" />
                        <span>End of the reel — you’re all caught up</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== FILMS & SEARCH ==================== */}
            {activeTab === 'search' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search films, directors, @cinephiles, or #tags..."
                      className="w-full bg-[#121826] border border-slate-800 focus:border-rose-500 focus:outline-none rounded-xl pl-12 pr-10 py-3.5 text-sm text-white placeholder-slate-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                        aria-label="Clear search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  {/* Tag Quick Strip */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {TRENDING_FILM_TAGS.map((tag) => {
                      const active =
                        searchQuery.toLowerCase() === `#${tag.toLowerCase()}`;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => {
                            setSearchQuery(`#${tag}`);
                            setSearchFilter('reviews');
                          }}
                          className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'bg-rose-600 text-white border-rose-500 font-semibold'
                              : 'bg-[#121826] text-slate-300 border-slate-800 hover:border-rose-500/40 hover:text-rose-300'
                          }`}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>

                  {/* Filter Switcher */}
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'films', label: `Films (${searchResults.films.length})` },
                      { id: 'people', label: `Cinephiles (${searchResults.people.length})` },
                      { id: 'reviews', label: `Reviews (${searchResults.reviews.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() =>
                          setSearchFilter(tab.id as 'all' | 'films' | 'people' | 'reviews')
                        }
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          searchFilter === tab.id
                            ? 'bg-rose-600/15 text-rose-400 border-rose-500/30'
                            : 'bg-[#121826] text-slate-400 border-slate-800 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Matching Films Grid */}
                {(searchFilter === 'all' || searchFilter === 'films') && (
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans px-1">
                      Film Catalog
                    </h2>
                    {searchResults.films.length === 0 ? (
                      <p className="text-sm text-slate-500 bg-[#121826] border border-slate-800 rounded-xl p-5 text-center">
                        No films matching "{searchQuery}".
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                        {searchResults.films.map((film) => {
                          const stat = filmStatsMap[film.id];
                          const inWatchlist = Boolean(watchlist[film.id]);
                          return (
                            <div
                              key={film.id}
                              className="bg-[#121826] border border-slate-800 hover:border-slate-700 rounded-xl overflow-hidden flex flex-col group transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => setActiveFilmId(film.id)}
                                className="relative aspect-[3/4] w-full overflow-hidden bg-[#0B0F17] text-left"
                              >
                                <FilmPosterImage
                                  posterUrl={film.posterUrl}
                                  title={film.title}
                                  director={film.director}
                                  year={film.year}
                                  className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                                />
                              </button>
                              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => setActiveFilmId(film.id)}
                                    className="font-display text-sm font-semibold text-white hover:text-rose-400 text-left line-clamp-1 transition-colors"
                                  >
                                    {film.title}
                                  </button>
                                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                    <span className="font-mono">{film.year}</span> · {film.director}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                                  <span className="font-mono text-xs text-amber-400 tabular-nums">
                                    {stat ? `★ ${stat.avg.toFixed(1)}` : 'Unrated'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleWatchlist(film)}
                                    className={`text-xs font-medium transition-colors ${
                                      inWatchlist
                                        ? 'text-rose-400'
                                        : 'text-slate-400 hover:text-white'
                                    }`}
                                    aria-label={
                                      inWatchlist ? 'Remove from watchlist' : 'Add to watchlist'
                                    }
                                  >
                                    {inWatchlist ? 'Watchlisted' : '+ Watchlist'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Matching Cinephiles */}
                {(searchFilter === 'all' || searchFilter === 'people') && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans px-1">
                      Cinephiles
                    </h2>
                    {searchResults.people.length === 0 ? (
                      <p className="text-sm text-slate-500 bg-[#121826] border border-slate-800 rounded-xl p-5 text-center">
                        No members found matching "{searchQuery}".
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {searchResults.people.map((u) => {
                          const following = isFollowingUid(u.uid);
                          return (
                            <div
                              key={u.uid}
                              className="bg-[#121826] border border-slate-800 hover:border-slate-700 rounded-xl p-3.5 flex items-center justify-between gap-3 transition-colors"
                            >
                              <div
                                onClick={() => openProfile(u.uid)}
                                className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                              >
                                <Avatar user={u} size="md" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-semibold text-sm text-white truncate">
                                      {u.displayName}
                                    </p>
                                    {u.verified && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-400 truncate font-mono">
                                    @{u.username} · {u.followersCount} followers
                                  </p>
                                  <p className="text-xs text-slate-500 truncate mt-0.5">
                                    {u.bio}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleToggleFollow(u.uid)}
                                className={`shrink-0 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                  following
                                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 border-slate-700'
                                    : 'bg-rose-600 text-white hover:bg-rose-500 border-rose-500'
                                }`}
                              >
                                {following ? 'Following' : 'Follow'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Matching Reviews */}
                {(searchFilter === 'all' || searchFilter === 'reviews') && (
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans px-1">
                      Matching Reviews
                    </h2>
                    {searchResults.reviews.length === 0 ? (
                      <p className="text-sm text-slate-500 bg-[#121826] border border-slate-800 rounded-xl p-5 text-center">
                        No reviews found matching "{searchQuery}".
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {searchResults.reviews.map((review) => {
                          const author = allProfiles[review.authorUid] || CURATED_PROFILES.editorial_clara;
                          const isLiked = review.isEditorial
                            ? Boolean(editorialLikes[review.id])
                            : Boolean(firestoreLikes[review.id]);
                          return (
                            <ReviewCard
                              key={review.id}
                              review={review}
                              author={author}
                              currentUid={uid}
                              isFollowing={isFollowingUid(author.uid)}
                              isLiked={isLiked}
                              isBookmarked={Boolean(bookmarkedIds[review.id])}
                              onToggleFollow={handleToggleFollow}
                              onToggleLike={handleToggleLike}
                              onToggleBookmark={handleToggleBookmark}
                              onOpenComments={setActiveCommentReviewId}
                              onOpenFilm={setActiveFilmId}
                              onShare={handleShareReview}
                              onOpenProfile={openProfile}
                              onTagClick={openHashtagSearch}
                              onDeleteReview={handleDeleteReview}
                            />
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            {/* ==================== NOTIFICATIONS ==================== */}
            {activeTab === 'notifications' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-white">
                      Notifications
                    </h1>
                    <p className="text-xs text-slate-400">
                      Likes, film discussion replies, and new followers
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600/15 hover:bg-rose-600/25 text-rose-400 text-xs font-semibold transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                {!currentProfile ? (
                  <div className="bg-[#121826] border border-slate-800 rounded-2xl p-8 text-center space-y-3">
                    <Bell className="w-9 h-9 text-slate-600 mx-auto" />
                    <p className="text-sm text-slate-300">
                      Sign in with Google to receive live alerts when fellow cinephiles like or reply to your reviews.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition-colors"
                    >
                      Sign In
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="bg-[#121826] border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                    <Bell className="w-9 h-9 text-slate-600 mx-auto" />
                    <p className="text-sm font-medium text-slate-300">
                      No notifications yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Publish a review or join a film discussion to start connecting.
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#121826] border border-slate-800 rounded-2xl divide-y divide-slate-800/80 overflow-hidden">
                    {notifications.map((n) => {
                      const actor = allProfiles[n.actorUid] || {
                        uid: n.actorUid,
                        displayName: 'Cinephile',
                        username: 'member',
                        bio: '',
                        followersCount: 0,
                        followingCount: 0,
                        verified: false,
                      };
                      const reviewRef = n.reviewId
                        ? allReviews.find((r) => r.id === n.reviewId)
                        : null;

                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            void markNotificationRead(n);
                            if (n.type === 'follow') {
                              openProfile(actor.uid);
                            } else if (reviewRef) {
                              setActiveCommentReviewId(reviewRef.id);
                            }
                          }}
                          className={`p-4 flex items-center gap-3.5 cursor-pointer transition-colors hover:bg-slate-800/50 ${
                            !n.read ? 'bg-rose-500/[0.06]' : ''
                          }`}
                        >
                          <Avatar user={actor} size="md" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-slate-200 leading-snug">
                              <span className="font-semibold text-white">
                                {actor.displayName}
                              </span>{' '}
                              {n.message}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                              {n.createdAtLabel}
                            </p>
                          </div>
                          {reviewRef && (
                            <div className="w-10 aspect-[3/4] rounded overflow-hidden border border-slate-800 shrink-0">
                              <FilmPosterImage
                                posterUrl={reviewRef.posterUrl}
                                title={reviewRef.filmTitle}
                                className="w-full h-full"
                              />
                            </div>
                          )}
                          {!n.read && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== PROFILE ==================== */}
            {activeTab === 'profile' && (
              <div className="space-y-5">
                <div className="bg-[#121826] border border-slate-800 rounded-2xl overflow-hidden shadow-xl shadow-black/25">
                  <div className="h-24 bg-gradient-to-r from-rose-950/70 via-[#1A2234] to-[#0B0F17] border-b border-slate-800/80" />
                  <div className="px-5 pb-5">
                    <div className="flex items-end justify-between -mt-10 mb-3.5 gap-3">
                      <Avatar
                        user={viewedUser}
                        size="lg"
                        className="ring-4 ring-[#121826]"
                      />
                      <div className="flex items-center gap-2 pb-1">
                        {isViewingOwnProfile ? (
                          <button
                            type="button"
                            onClick={() => setIsEditProfileOpen(true)}
                            className="px-4 py-2 rounded-xl bg-[#0B0F17] hover:bg-slate-800 border border-slate-700 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-rose-400" />
                            Edit Profile
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleFollow(viewedUser.uid)}
                            className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                              isFollowingUid(viewedUser.uid)
                                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700'
                                : 'bg-rose-600 text-white hover:bg-rose-500 border-rose-500'
                            }`}
                          >
                            {isFollowingUid(viewedUser.uid) ? (
                              <>
                                <UserCheck className="w-4 h-4" />
                                Following
                              </>
                            ) : (
                              <>
                                <UserPlus className="w-4 h-4" />
                                Follow
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5">
                        <h1 className="font-display text-2xl font-bold text-white">
                          {viewedUser.displayName}
                        </h1>
                        {viewedUser.verified && (
                          <CheckCircle2 className="w-4 h-4 text-rose-500" />
                        )}
                      </div>
                      <p className="font-mono text-xs text-slate-400">
                        @{viewedUser.username}
                      </p>
                    </div>

                    {viewedUser.bio && (
                      <p className="text-sm text-slate-200 mt-3 leading-relaxed">
                        {viewedUser.bio}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs text-slate-400">
                      {viewedUser.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-rose-400" />
                          {viewedUser.location}
                        </span>
                      )}
                      {viewedUser.favoriteDirector && (
                        <span className="inline-flex items-center gap-1">
                          <Clapperboard className="w-3.5 h-3.5 text-rose-400" />
                          Favorite Director: {viewedUser.favoriteDirector}
                        </span>
                      )}
                    </div>

                    {viewedUser.favoriteFilms && viewedUser.favoriteFilms.length > 0 && (
                      <p className="text-xs text-slate-400 mt-2">
                        <span className="text-slate-500 uppercase tracking-wider text-[10px] font-semibold mr-2">
                          Favorites
                        </span>
                        {viewedUser.favoriteFilms.join(' · ')}
                      </p>
                    )}

                    <div className="grid grid-cols-3 gap-2 mt-5 pt-4 border-t border-slate-800/80 text-center">
                      <div className="bg-[#0B0F17]/70 rounded-xl py-2.5">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {profileReviews.length}
                        </p>
                        <p className="text-[11px] text-slate-400">Reviews</p>
                      </div>
                      <div className="bg-[#0B0F17]/70 rounded-xl py-2.5">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {viewedUser.followersCount.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-slate-400">Followers</p>
                      </div>
                      <div className="bg-[#0B0F17]/70 rounded-xl py-2.5">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {viewedUser.followingCount}
                        </p>
                        <p className="text-[11px] text-slate-400">Following</p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 bg-[#121826] border border-slate-800 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setProfileSection('reviews')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        profileSection === 'reviews'
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Reviews ({profileReviews.length})
                    </button>
                    {isViewingOwnProfile && (
                      <>
                        <button
                          type="button"
                          onClick={() => setProfileSection('watchlist')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            profileSection === 'watchlist'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Watchlist ({watchlistEntries.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileSection('bookmarks')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                            profileSection === 'bookmarks'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Bookmark className="w-3 h-3" />
                          Saved ({bookmarkedReviews.length})
                        </button>
                      </>
                    )}
                  </div>

                  {profileSection !== 'watchlist' && (
                    <div className="flex items-center gap-1 bg-[#121826] border border-slate-800 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setProfileLayout('grid')}
                        className={`p-1.5 rounded-lg transition-colors ${
                          profileLayout === 'grid'
                            ? 'bg-slate-800 text-rose-400'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        aria-label="Poster grid view"
                      >
                        <Grid className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileLayout('list')}
                        className={`p-1.5 rounded-lg transition-colors ${
                          profileLayout === 'list'
                            ? 'bg-slate-800 text-rose-400'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        aria-label="List view"
                      >
                        <List className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Profile Content */}
                {isViewingOwnProfile && profileSection === 'watchlist' ? (
                  watchlistEntries.length === 0 ? (
                    <div className="bg-[#121826] border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                      <FilmIcon className="w-8 h-8 text-slate-600 mx-auto" />
                      <p className="text-sm font-medium text-slate-300">
                        Your watchlist is empty
                      </p>
                      <p className="text-xs text-slate-500">
                        Browse Films & Search to queue movies you want to catch next.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      {watchlistEntries.map((item) => {
                        const catalogFilm = allFilms.find((f) => f.id === item.filmId) || {
                          id: item.filmId,
                          title: item.filmTitle,
                          year: item.filmYear,
                          director: item.filmDirector,
                          runtimeMins: 120,
                          genres: ['Drama'],
                          synopsis: '',
                          posterUrl: item.posterUrl,
                        };
                        return (
                          <div
                            key={item.filmId}
                            className="bg-[#121826] border border-slate-800 rounded-xl overflow-hidden flex flex-col"
                          >
                            <button
                              type="button"
                              onClick={() => setActiveFilmId(catalogFilm.id)}
                              className="aspect-[3/4] w-full overflow-hidden bg-[#0B0F17]"
                            >
                              <FilmPosterImage
                                posterUrl={item.posterUrl}
                                title={item.filmTitle}
                                director={item.filmDirector}
                                year={item.filmYear}
                                className="w-full h-full hover:scale-105 transition-transform duration-300"
                              />
                            </button>
                            <div className="p-3 space-y-1">
                              <p className="font-display text-sm font-semibold text-white truncate">
                                {item.filmTitle}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                <span className="font-mono">{item.filmYear}</span> · {item.filmDirector}
                              </p>
                              <button
                                type="button"
                                onClick={() => handleToggleWatchlist(catalogFilm)}
                                className="text-xs text-rose-400 hover:text-rose-300 pt-1"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : activeProfileReviews.length === 0 ? (
                  <div className="bg-[#121826] border border-slate-800 rounded-2xl p-10 text-center space-y-2">
                    <Bookmark className="w-8 h-8 text-slate-600 mx-auto" />
                    <p className="text-sm font-medium text-slate-300">
                      {profileSection === 'bookmarks'
                        ? 'No saved reviews yet'
                        : 'No film reviews logged yet'}
                    </p>
                  </div>
                ) : profileLayout === 'grid' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {activeProfileReviews.map((review) => (
                      <button
                        key={review.id}
                        type="button"
                        onClick={() => setActiveCommentReviewId(review.id)}
                        className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[#121826] border border-slate-800 text-left focus:outline-none focus:ring-2 focus:ring-rose-500"
                      >
                        <FilmPosterImage
                          posterUrl={review.posterUrl}
                          title={review.filmTitle}
                          director={review.filmDirector}
                          year={review.filmYear}
                          className="w-full h-full group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-3 space-y-1">
                          <p className="font-display text-xs font-semibold text-white line-clamp-1">
                            {review.filmTitle}
                          </p>
                          <StarRatingDisplay rating={review.rating} size="xs" />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeProfileReviews.map((review) => {
                      const author = allProfiles[review.authorUid] || viewedUser;
                      const isLiked = review.isEditorial
                        ? Boolean(editorialLikes[review.id])
                        : Boolean(firestoreLikes[review.id]);
                      return (
                        <ReviewCard
                          key={review.id}
                          review={review}
                          author={author}
                          currentUid={uid}
                          isFollowing={isFollowingUid(author.uid)}
                          isLiked={isLiked}
                          isBookmarked={Boolean(bookmarkedIds[review.id])}
                          onToggleFollow={handleToggleFollow}
                          onToggleLike={handleToggleLike}
                          onToggleBookmark={handleToggleBookmark}
                          onOpenComments={setActiveCommentReviewId}
                          onOpenFilm={setActiveFilmId}
                          onShare={handleShareReview}
                          onOpenProfile={openProfile}
                          onTagClick={openHashtagSearch}
                          onDeleteReview={handleDeleteReview}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </main>

          {/* Desktop Right Rail */}
          <aside className="hidden xl:block w-80 shrink-0 space-y-5">
            <div className="sticky top-6 space-y-5">
              {/* Featured Screenings */}
              <div className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-white">
                    Curated Program
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFilter('films');
                      setSearchQuery('');
                      setActiveTab('search');
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 font-medium"
                  >
                    All films
                  </button>
                </div>

                <div className="space-y-2.5">
                  {allFilms.slice(0, 3).map((film) => {
                    const stat = filmStatsMap[film.id];
                    return (
                      <button
                        key={film.id}
                        type="button"
                        onClick={() => setActiveFilmId(film.id)}
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#0B0F17]/80 transition-colors text-left group"
                      >
                        <div className="w-11 aspect-[3/4] rounded-md overflow-hidden border border-slate-800 shrink-0">
                          <FilmPosterImage
                            posterUrl={film.posterUrl}
                            title={film.title}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-sm font-semibold text-white group-hover:text-rose-400 truncate transition-colors">
                            {film.title}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            <span className="font-mono">{film.year}</span> · {film.director}
                          </p>
                          {stat && (
                            <p className="font-mono text-[11px] text-amber-400 mt-0.5 tabular-nums">
                              ★ {stat.avg.toFixed(1)} · {stat.count} reviews
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Trending Film Tags */}
              <div className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-rose-500" />
                  <h3 className="text-sm font-bold text-white">Trending Topics</h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TRENDING_FILM_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => openHashtagSearch(tag)}
                      className="px-2.5 py-1 rounded-lg bg-[#0B0F17] hover:bg-rose-600/15 border border-slate-800 hover:border-rose-500/30 text-xs text-slate-300 hover:text-rose-300 transition-colors"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Featured Cinephiles */}
              <div className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Cinephiles to Follow</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFilter('people');
                      setSearchQuery('');
                      setActiveTab('search');
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 font-medium"
                  >
                    See all
                  </button>
                </div>
                <div className="space-y-3">
                  {suggestedCinephiles.map((u) => {
                    const following = isFollowingUid(u.uid);
                    return (
                      <div
                        key={u.uid}
                        className="flex items-center justify-between gap-2.5"
                      >
                        <div
                          onClick={() => openProfile(u.uid)}
                          className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
                        >
                          <Avatar user={u} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white group-hover:text-rose-400 truncate transition-colors">
                              {u.displayName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-400 truncate">
                              @{u.username}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleFollow(u.uid)}
                          className={`shrink-0 px-3 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                            following
                              ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 border-slate-700'
                              : 'bg-rose-600/15 text-rose-400 hover:bg-rose-600 hover:text-white border-rose-500/30'
                          }`}
                        >
                          {following ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#0B0F17]/95 backdrop-blur-md border-t border-slate-800/90 px-2 py-1.5"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'home' ? 'text-rose-400' : 'text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium">Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'search' ? 'text-rose-400' : 'text-slate-400'
            }`}
          >
            <Search className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium">Films</span>
          </button>

          <button
            type="button"
            onClick={() => openComposerForFilm(null)}
            className="flex flex-col items-center py-1 rounded-xl text-white"
            aria-label="Log film review"
          >
            <div className="w-10 h-10 rounded-xl bg-rose-600 flex items-center justify-center shadow-lg shadow-rose-900/40">
              <Plus className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`relative flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'notifications' ? 'text-rose-400' : 'text-slate-400'
            }`}
          >
            <div className="relative">
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </div>
            <span className="text-[10px] mt-0.5 font-medium">Alerts</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (currentProfile) {
                openProfile(currentProfile.uid);
              } else {
                setIsAuthModalOpen(true);
              }
            }}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'profile' && isViewingOwnProfile
                ? 'text-rose-400'
                : 'text-slate-400'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium">Profile</span>
          </button>
        </div>
      </nav>

      {/* Modals & Drawers */}
      {activeFilm && (
        <FilmDetailModal
          film={activeFilm}
          reviews={allReviews}
          profiles={allProfiles}
          isInWatchlist={Boolean(watchlist[activeFilm.id])}
          onClose={() => setActiveFilmId(null)}
          onToggleWatchlist={handleToggleWatchlist}
          onWriteReview={(film) => {
            setActiveFilmId(null);
            openComposerForFilm(film);
          }}
          onOpenComments={(reviewId) => {
            setActiveFilmId(null);
            setActiveCommentReviewId(reviewId);
          }}
          onOpenProfile={openProfile}
        />
      )}

      {isComposerOpen && (
        <LogReviewModal
          films={allFilms}
          initialFilm={composerInitialFilm}
          onClose={() => setIsComposerOpen(false)}
          onPublish={handlePublishReview}
        />
      )}

      {isEditProfileOpen && currentProfile && (
        <EditProfileModal
          profile={currentProfile}
          onClose={() => setIsEditProfileOpen(false)}
          onSave={handleSaveProfile}
        />
      )}

      {isAuthModalOpen && (
        <AuthModal
          isSignedIn={Boolean(fbUser)}
          needsOnboarding={needsOnboarding}
          defaultDisplayName={defaultDisplayName}
          defaultUsername={defaultUsername}
          onGoogleSignIn={handleGoogleSignIn}
          onCompleteOnboarding={handleCompleteOnboarding}
          onSignOut={handleSignOut}
          onClose={() => setIsAuthModalOpen(false)}
        />
      )}

      {activeCommentReview && (
        <DiscussionDrawer
          review={activeCommentReview}
          comments={activeComments}
          profiles={allProfiles}
          currentUid={uid}
          currentProfile={currentProfile}
          onClose={() => setActiveCommentReviewId(null)}
          onAddComment={handleAddComment}
          onDeleteComment={handleDeleteComment}
          onOpenProfile={openProfile}
          onRequestAuth={() => setIsAuthModalOpen(true)}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#1A2234] border border-rose-500/40 text-white text-xs sm:text-sm font-medium shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
