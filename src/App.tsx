import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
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
  Play,
  Plus,
  Search,
  Sparkles,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video as VideoIcon,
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
  CURATED_VIDEO_COMMENTS,
  CURATED_VIDEOS,
  TRENDING_FILM_TAGS,
} from './data/cinemaCatalog';
import type {
  CinemaVideo,
  CineNotification,
  CinephileProfile,
  Film,
  FilmReview,
  ReviewComment,
  VideoComment,
  WatchlistEntry,
} from './types/cinema';
import {
  removeLocalVideoBlob,
  saveLocalVideoBlob,
} from './utils/videoStorage';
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
import { VideoReelFeed } from './components/VideoReelFeed';
import {
  AuthModal,
  DiscussionDrawer,
  EditProfileModal,
  LogReviewModal,
  UploadVideoModal,
  VideoDiscussionDrawer,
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

  // Video Reels state
  const [firestoreVideos, setFirestoreVideos] = useState<CinemaVideo[]>([]);
  const [editorialVideos, setEditorialVideos] = useState<CinemaVideo[]>(CURATED_VIDEOS);
  const [editorialVideoComments, setEditorialVideoComments] =
    useState<Record<string, VideoComment[]>>(CURATED_VIDEO_COMMENTS);
  const [editorialVideoLikes, setEditorialVideoLikes] = useState<Record<string, boolean>>({});
  const [firestoreVideoLikes, setFirestoreVideoLikes] = useState<Record<string, boolean>>({});
  const [activeVideoComments, setActiveVideoComments] = useState<VideoComment[]>([]);

  // Firestore user-scoped state
  const [firestoreLikes, setFirestoreLikes] = useState<Record<string, boolean>>({});
  const [firestoreFollowing, setFirestoreFollowing] = useState<Record<string, boolean>>({});
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>({});
  const [watchlist, setWatchlist] = useState<Record<string, WatchlistEntry>>({});
  const [notifications, setNotifications] = useState<CineNotification[]>([]);
  const [activeComments, setActiveComments] = useState<ReviewComment[]>([]);

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<'home' | 'reels' | 'search' | 'notifications' | 'profile'>('home');
  const [feedMode, setFeedMode] = useState<'following' | 'discover'>('discover');
  const [viewedProfileUid, setViewedProfileUid] = useState<string>('editorial_clara');
  const [profileSection, setProfileSection] = useState<'reviews' | 'reels' | 'watchlist' | 'bookmarks'>('reviews');
  const [profileLayout, setProfileLayout] = useState<'grid' | 'list'>('list');
  const [showScrollUp, setShowScrollUp] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<'all' | 'films' | 'people' | 'reviews'>('all');

  // Modals & UI feedback
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isVideoUploadOpen, setIsVideoUploadOpen] = useState(false);
  const [composerInitialFilm, setComposerInitialFilm] = useState<Film | null>(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeFilmId, setActiveFilmId] = useState<string | null>(null);
  const [activeCommentReviewId, setActiveCommentReviewId] = useState<string | null>(null);
  const [activeCommentVideoId, setActiveCommentVideoId] = useState<string | null>(null);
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

  // Track window scroll position for floating Scroll-Up button
  useEffect(() => {
    const onScroll = () => {
      setShowScrollUp(window.scrollY > 340);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToPageTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
            avatarGradient: data.avatarGradient || 'from-blue-600 to-sky-400',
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

    const videosQuery = query(
      collection(db, 'videos'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubVideos = onSnapshot(
      videosQuery,
      (snap) => {
        const next: CinemaVideo[] = snap.docs.map((d) => {
          const data = d.data();
          const createdMs = tsToMs(data.createdAt);
          return {
            id: d.id,
            authorUid: data.authorUid,
            title: data.title,
            filmTitle: data.filmTitle,
            director: data.director || '',
            caption: data.caption,
            tags: Array.isArray(data.tags) ? data.tags : [],
            videoUrl: data.videoUrl || '',
            posterUrl: data.posterUrl || '',
            hasLocalBlob: Boolean(data.hasLocalBlob),
            durationSec: typeof data.durationSec === 'number' ? data.durationSec : 30,
            aspectLabel: data.aspectLabel || '16:9 Reel',
            likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
            commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
            createdAtLabel: formatRelativeTime(createdMs),
            createdAtMs: createdMs,
            isEditorial: false,
          };
        });
        setFirestoreVideos(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'videos')
    );

    return () => {
      unsubProfiles();
      unsubFilms();
      unsubReviews();
      unsubVideos();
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
      setFirestoreVideoLikes({});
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

  // Check per-video likes for signed-in user on visible Firestore videos
  useEffect(() => {
    if (!authReady || !uid || firestoreVideos.length === 0) return;
    let cancelled = false;

    const checkVideoLikes = async () => {
      try {
        const checks = await Promise.all(
          firestoreVideos.slice(0, 30).map(async (vid) => {
            const likeSnap = await getDoc(doc(db, 'videos', vid.id, 'likes', uid));
            return [vid.id, likeSnap.exists()] as const;
          })
        );
        if (!cancelled) {
          setFirestoreVideoLikes(Object.fromEntries(checks));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, 'videos/*/likes');
      }
    };

    void checkVideoLikes();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, firestoreVideos]);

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

  const allVideos = useMemo<CinemaVideo[]>(() => {
    return [...firestoreVideos, ...editorialVideos].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [firestoreVideos, editorialVideos]);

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

  // Review Discussion Drawer Listener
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

  // Video Discussion Drawer Listener
  const activeCommentVideo = useMemo(
    () => allVideos.find((v) => v.id === activeCommentVideoId) || null,
    [allVideos, activeCommentVideoId]
  );

  useEffect(() => {
    if (!activeCommentVideo) {
      setActiveVideoComments([]);
      return;
    }

    if (activeCommentVideo.isEditorial) {
      setActiveVideoComments(editorialVideoComments[activeCommentVideo.id] || []);
      return;
    }

    const commentsQ = query(
      collection(db, 'videos', activeCommentVideo.id, 'comments'),
      where('videoId', '==', activeCommentVideo.id),
      limit(50)
    );
    const unsub = onSnapshot(
      commentsQ,
      (snap) => {
        const next: VideoComment[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ms = tsToMs(data.createdAt);
            return {
              id: d.id,
              videoId: data.videoId,
              authorUid: data.authorUid,
              text: data.text,
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setActiveVideoComments(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `videos/${activeCommentVideo.id}/comments`
        )
    );
    return unsub;
  }, [activeCommentVideo, editorialVideoComments]);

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

  const isLikedVideo = useCallback(
    (video: CinemaVideo): boolean => {
      return video.isEditorial
        ? Boolean(editorialVideoLikes[video.id])
        : Boolean(firestoreVideoLikes[video.id]);
    },
    [editorialVideoLikes, firestoreVideoLikes]
  );

  // --- Auth & Profile Handlers ---
  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
    const user = auth.currentUser;
    if (user) {
      const snap = await getDoc(doc(db, 'publicProfiles', user.uid));
      if (snap.exists()) {
        setNeedsOnboarding(false);
        setIsAuthModalOpen(false);
        showToast('Signed in to Magic Blue');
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
      email: (user.email || 'member@magicblue.app').slice(0, 254),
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
      avatarGradient: 'from-blue-600 to-sky-400',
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
      showToast(`Welcome to Magic Blue, @${payload.username}`);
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

  // --- Video Upload, Playback & Social Mutations ---
  const handlePublishVideo = async (payload: {
    file: File | null;
    videoUrl: string;
    title: string;
    filmTitle: string;
    director: string;
    caption: string;
    durationSec: number;
    aspectLabel: string;
    posterUrl: string;
  }) => {
    if (!requireSignedInProfile() || !uid) return;

    const videoId = `vid_${uid.slice(0, 8)}_${Date.now()}`;
    const hasLocalBlob = Boolean(payload.file);

    if (payload.file) {
      await saveLocalVideoBlob(videoId, payload.file);
    }

    const tags = extractHashtags(payload.caption);
    const batch = writeBatch(db);
    batch.set(doc(db, 'videos', videoId), {
      authorUid: uid,
      title: payload.title.slice(0, 140),
      filmTitle: payload.filmTitle.slice(0, 140),
      director: payload.director.slice(0, 100),
      caption: payload.caption.slice(0, 600),
      tags,
      videoUrl: payload.videoUrl.slice(0, 500),
      posterUrl: payload.posterUrl && payload.posterUrl.length <= 500 ? payload.posterUrl : '',
      hasLocalBlob,
      durationSec: Math.max(0, Math.min(7200, Math.round(payload.durationSec))),
      aspectLabel: payload.aspectLabel.slice(0, 30),
      likesCount: 0,
      commentsCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setActiveTab('reels');
      showToast(`Uploaded "${payload.title}" to Cinema Reels`);
    } catch (err) {
      if (hasLocalBlob) {
        await removeLocalVideoBlob(videoId);
      }
      handleFirestoreError(err, OperationType.WRITE, `videos/${videoId}`);
    }
  };

  const handleDeleteVideo = async (video: CinemaVideo) => {
    if (!uid || video.isEditorial) return;
    try {
      await deleteDoc(doc(db, 'videos', video.id));
      if (video.hasLocalBlob) {
        await removeLocalVideoBlob(video.id);
      }
      showToast('Video reel deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `videos/${video.id}`);
    }
  };

  const handleToggleVideoLike = async (video: CinemaVideo) => {
    if (video.isEditorial) {
      const nextLiked = !editorialVideoLikes[video.id];
      setEditorialVideoLikes((prev) => ({ ...prev, [video.id]: nextLiked }));
      setEditorialVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? {
                ...v,
                likesCount: nextLiked ? v.likesCount + 1 : Math.max(0, v.likesCount - 1),
              }
            : v
        )
      );
      return;
    }

    if (!requireSignedInProfile() || !uid) return;
    const alreadyLiked = Boolean(firestoreVideoLikes[video.id]);
    const batch = writeBatch(db);
    const likeRef = doc(db, 'videos', video.id, 'likes', uid);
    const videoRef = doc(db, 'videos', video.id);

    if (alreadyLiked) {
      batch.delete(likeRef);
      batch.update(videoRef, {
        likesCount: Math.max(0, video.likesCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        uid,
        videoId: video.id,
        createdAt: serverTimestamp(),
      });
      batch.update(videoRef, {
        likesCount: video.likesCount + 1,
        updatedAt: serverTimestamp(),
      });
    }

    setFirestoreVideoLikes((prev) => ({ ...prev, [video.id]: !alreadyLiked }));
    try {
      await batch.commit();
    } catch (err) {
      setFirestoreVideoLikes((prev) => ({ ...prev, [video.id]: alreadyLiked }));
      handleFirestoreError(err, OperationType.WRITE, `videos/${video.id}/likes/${uid}`);
    }
  };

  const handleAddVideoComment = async (video: CinemaVideo, text: string) => {
    if (!requireSignedInProfile() || !uid) return;

    if (video.isEditorial) {
      const newComment: VideoComment = {
        id: `ed_vc_${Date.now()}`,
        videoId: video.id,
        authorUid: uid,
        text,
        createdAtLabel: 'Just now',
        createdAtMs: Date.now(),
      };
      setEditorialVideoComments((prev) => ({
        ...prev,
        [video.id]: [...(prev[video.id] || []), newComment],
      }));
      setEditorialVideos((prev) =>
        prev.map((v) =>
          v.id === video.id ? { ...v, commentsCount: v.commentsCount + 1 } : v
        )
      );
      showToast('Reel comment posted');
      return;
    }

    const commentId = `vc_${uid.slice(0, 8)}_${Date.now()}`;
    const batch = writeBatch(db);
    batch.set(doc(db, 'videos', video.id, 'comments', commentId), {
      videoId: video.id,
      authorUid: uid,
      text: text.slice(0, 600),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'videos', video.id), {
      commentsCount: video.commentsCount + 1,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      showToast('Reel comment posted');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `videos/${video.id}/comments/${commentId}`);
    }
  };

  const handleDeleteVideoComment = async (video: CinemaVideo, commentId: string) => {
    if (!uid) return;

    if (video.isEditorial) {
      setEditorialVideoComments((prev) => ({
        ...prev,
        [video.id]: (prev[video.id] || []).filter((c) => c.id !== commentId),
      }));
      setEditorialVideos((prev) =>
        prev.map((v) =>
          v.id === video.id
            ? { ...v, commentsCount: Math.max(0, v.commentsCount - 1) }
            : v
        )
      );
      showToast('Comment deleted');
      return;
    }

    const batch = writeBatch(db);
    batch.delete(doc(db, 'videos', video.id, 'comments', commentId));
    batch.update(doc(db, 'videos', video.id), {
      commentsCount: Math.max(0, video.commentsCount - 1),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      showToast('Comment deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `videos/${video.id}/comments/${commentId}`);
    }
  };

  const handleShareReview = (review: FilmReview) => {
    const shareUrl = `${window.location.origin}/?review=${review.id}`;
    copyToClipboard(shareUrl).then(() => {
      showToast('Review link copied');
    });
  };

  const handleShareVideo = (video: CinemaVideo) => {
    const shareUrl = `${window.location.origin}/?reel=${video.id}`;
    copyToClipboard(shareUrl).then(() => {
      showToast('Video reel link copied');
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

  const openVideoUploader = () => {
    if (!requireSignedInProfile()) return;
    setIsVideoUploadOpen(true);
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
  const profileVideos = useMemo(
    () => allVideos.filter((v) => v.authorUid === viewedUser.uid),
    [allVideos, viewedUser.uid]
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
    id: 'home' | 'reels' | 'search' | 'notifications' | 'profile';
    label: string;
    icon: typeof Home;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Screening Feed', icon: Home },
    { id: 'reels', label: 'Video Reels', icon: VideoIcon, badge: allVideos.length },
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
    <div className="min-h-screen bg-[#050914] bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.16),transparent_58%)] text-slate-100 font-sans selection:bg-sky-500/30 selection:text-sky-200">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bg-[#070D1D]/95 backdrop-blur-xl border-r border-[#1C2B4F] flex-col justify-between p-5 z-30">
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-3 px-2 group text-left"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-sky-400 flex items-center justify-center shadow-lg shadow-blue-900/50 group-hover:scale-105 transition-transform">
              <FilmIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="block font-display text-xl font-bold text-white tracking-tight">
                Magic Blue
              </span>
              <span className="block text-[11px] text-sky-400 font-medium">
                Cinema & Video Reels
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
                      ? 'bg-blue-600/20 text-sky-300 border-sky-400/35 shadow-sm shadow-blue-950/50'
                      : 'text-slate-300 hover:bg-[#0B1224] hover:text-white border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                        item.id === 'notifications'
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#111C38] text-sky-300 border border-[#1C2B4F]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => openComposerForFilm(null)}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              Log & Review Film
            </button>

            <button
              type="button"
              onClick={openVideoUploader}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B1224] hover:bg-[#111C38] border border-[#1C2B4F] hover:border-sky-400/50 text-sky-300 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Upload Video Reel
            </button>
          </div>
        </div>

        {/* Account Footer */}
        <div className="pt-4 border-t border-[#1C2B4F]">
          {currentProfile ? (
            <div className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#0B1224] transition-colors">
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
                className="p-2 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-[#111C38] transition-colors"
                aria-label="Account options"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="w-full py-2.5 px-3.5 rounded-xl bg-[#0B1224] hover:bg-[#111C38] border border-[#1C2B4F] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4 text-sky-400" />
              Sign In with Google
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      {activeTab !== 'reels' && (
        <header className="md:hidden sticky top-0 z-30 bg-[#050914]/90 backdrop-blur-md border-b border-[#1C2B4F] px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-sky-400 flex items-center justify-center shadow shadow-blue-900/50">
              <FilmIcon className="w-4 h-4 text-white" />
            </div>
            <span className="font-display font-bold text-lg text-white tracking-tight">
              Magic Blue
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openVideoUploader}
              className="px-2.5 py-1.5 rounded-lg bg-blue-600/20 border border-sky-400/35 text-xs font-semibold text-sky-300 hover:bg-blue-600 hover:text-white flex items-center gap-1 transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-[#0B1224] border border-[#1C2B4F] text-xs font-semibold text-slate-200 hover:border-sky-400/50 flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5 text-sky-400" />
              {currentProfile ? `@${currentProfile.username}` : 'Sign In'}
            </button>
          </div>
        </header>
      )}

      {/* Main Container */}
      <div
        className={`md:pl-64 flex justify-center ${
          activeTab === 'reels'
            ? 'h-[calc(100dvh-61px)] md:h-screen overflow-hidden'
            : 'min-h-screen'
        }`}
      >
        <div
          className={`w-full flex ${
            activeTab === 'reels'
              ? 'max-w-3xl h-full p-0 sm:px-6 md:py-4'
              : 'max-w-5xl gap-8 px-3 sm:px-6 pt-4 pb-24 md:py-6'
          }`}
        >
          {/* Center Column */}
          <main
            className={
              activeTab === 'reels'
                ? 'flex-1 h-full w-full min-w-0'
                : 'flex-1 max-w-2xl mx-auto w-full min-w-0'
            }
          >
            {/* ==================== HOME FEED ==================== */}
            {activeTab === 'home' && (
              <div className="space-y-4">
                <div className="sticky top-[57px] md:top-0 z-20 bg-[#050914]/90 backdrop-blur-md pb-3 pt-1">
                  <div className="grid grid-cols-2 p-1 bg-[#0B1224] border border-[#1C2B4F] rounded-xl">
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className={`py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                        feedMode === 'discover'
                          ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Compass className="w-4 h-4" />
                      Discover
                    </button>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('following')}
                      className={`py-2.5 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                        feedMode === 'following'
                          ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      Following
                    </button>
                  </div>
                </div>

                {/* Quick Dual Action Card (Review + Upload Video) */}
                <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 shadow-lg shadow-blue-950/25">
                  <div
                    onClick={() => openComposerForFilm(null)}
                    className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer group"
                  >
                    <Avatar user={currentProfile} size="sm" />
                    <span className="text-sm text-slate-400 group-hover:text-slate-200 truncate">
                      {currentProfile
                        ? `What did you watch tonight, ${currentProfile.displayName.split(' ')[0]}?`
                        : 'Sign in to log a film review or upload a clip...'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openComposerForFilm(null)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600 text-sky-300 hover:text-white border border-sky-400/30 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <PenLine className="w-3.5 h-3.5" />
                      Review
                    </button>
                    <button
                      type="button"
                      onClick={openVideoUploader}
                      className="px-3 py-1.5 rounded-lg bg-[#111C38] hover:bg-blue-600 text-slate-200 hover:text-white border border-[#1C2B4F] text-xs font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      Upload Video
                    </button>
                  </div>
                </div>

                {/* Feed Cards */}
                {isFeedLoading ? (
                  <div className="space-y-4">
                    <ReviewSkeleton />
                    <ReviewSkeleton />
                  </div>
                ) : displayedReviews.length === 0 ? (
                  <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-10 text-center space-y-3">
                    <Clapperboard className="w-10 h-10 text-sky-400/50 mx-auto" />
                    <h3 className="font-display text-lg font-semibold text-white">
                      Your Following feed is quiet
                    </h3>
                    <p className="text-sm text-slate-400 max-w-xs mx-auto">
                      Follow film programmers and fellow cinephiles in Discover to see their latest star ratings here.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm transition-colors"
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
                            className="w-full py-3 rounded-xl bg-[#0B1224] hover:bg-[#111C38] border border-[#1C2B4F] text-sm font-medium text-sky-400 transition-colors"
                          >
                            Load more reviews
                          </button>
                        )}
                      </div>
                    )}

                    {!hasMoreReviews && displayedReviews.length > 0 && (
                      <div className="text-center py-6 text-xs text-slate-500 flex items-center justify-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-sky-400/80" />
                        <span>End of the reel — you’re all caught up</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== VIDEO REELS (SCROLL UP / DOWN) ==================== */}
            {activeTab === 'reels' && (
              <VideoReelFeed
                videos={allVideos}
                profiles={allProfiles}
                currentUid={uid}
                isFollowingUid={isFollowingUid}
                isLikedVideo={isLikedVideo}
                onToggleFollow={handleToggleFollow}
                onToggleLike={handleToggleVideoLike}
                onOpenComments={setActiveCommentVideoId}
                onShare={handleShareVideo}
                onOpenProfile={openProfile}
                onTagClick={openHashtagSearch}
                onDeleteVideo={handleDeleteVideo}
                onOpenUpload={openVideoUploader}
              />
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
                      className="w-full bg-[#0B1224] border border-[#1C2B4F] focus:border-sky-400 focus:outline-none rounded-xl pl-12 pr-10 py-3.5 text-sm text-white placeholder-slate-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#111C38]"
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
                              ? 'bg-blue-600 text-white border-sky-400 font-semibold'
                              : 'bg-[#0B1224] text-slate-300 border-[#1C2B4F] hover:border-sky-400/50 hover:text-sky-300'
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
                            ? 'bg-blue-600/20 text-sky-300 border-sky-400/40'
                            : 'bg-[#0B1224] text-slate-400 border-[#1C2B4F] hover:text-white'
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
                      <p className="text-sm text-slate-500 bg-[#0B1224] border border-[#1C2B4F] rounded-xl p-5 text-center">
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
                              className="bg-[#0B1224] border border-[#1C2B4F] hover:border-sky-400/40 rounded-xl overflow-hidden flex flex-col group transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => setActiveFilmId(film.id)}
                                className="relative aspect-[3/4] w-full overflow-hidden bg-[#050914] text-left"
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
                                    className="font-display text-sm font-semibold text-white hover:text-sky-400 text-left line-clamp-1 transition-colors"
                                  >
                                    {film.title}
                                  </button>
                                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                    <span className="font-mono">{film.year}</span> · {film.director}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between pt-1 border-t border-[#1C2B4F]/80">
                                  <span className="font-mono text-xs text-amber-400 tabular-nums">
                                    {stat ? `★ ${stat.avg.toFixed(1)}` : 'Unrated'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleWatchlist(film)}
                                    className={`text-xs font-medium transition-colors ${
                                      inWatchlist
                                        ? 'text-sky-400'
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
                      <p className="text-sm text-slate-500 bg-[#0B1224] border border-[#1C2B4F] rounded-xl p-5 text-center">
                        No members found matching "{searchQuery}".
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {searchResults.people.map((u) => {
                          const following = isFollowingUid(u.uid);
                          return (
                            <div
                              key={u.uid}
                              className="bg-[#0B1224] border border-[#1C2B4F] hover:border-sky-400/40 rounded-xl p-3.5 flex items-center justify-between gap-3 transition-colors"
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
                                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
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
                                    ? 'bg-[#111C38] text-slate-300 hover:bg-[#16254A] border-[#1C2B4F]'
                                    : 'bg-blue-600 text-white hover:bg-blue-500 border-sky-400/40'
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
                      <p className="text-sm text-slate-500 bg-[#0B1224] border border-[#1C2B4F] rounded-xl p-5 text-center">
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 text-sky-300 text-xs font-semibold transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                {!currentProfile ? (
                  <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-8 text-center space-y-3">
                    <Bell className="w-9 h-9 text-sky-400/50 mx-auto" />
                    <p className="text-sm text-slate-300">
                      Sign in with Google to receive live alerts when fellow cinephiles like or reply to your reviews.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors"
                    >
                      Sign In
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-10 text-center space-y-2">
                    <Bell className="w-9 h-9 text-sky-400/50 mx-auto" />
                    <p className="text-sm font-medium text-slate-300">
                      No notifications yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Publish a review or upload a video reel to start connecting.
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl divide-y divide-[#1C2B4F]/80 overflow-hidden">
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
                          className={`p-4 flex items-center gap-3.5 cursor-pointer transition-colors hover:bg-[#111C38]/70 ${
                            !n.read ? 'bg-blue-600/10' : ''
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
                            <div className="w-10 aspect-[3/4] rounded overflow-hidden border border-[#1C2B4F] shrink-0">
                              <FilmPosterImage
                                posterUrl={reviewRef.posterUrl}
                                title={reviewRef.filmTitle}
                                className="w-full h-full"
                              />
                            </div>
                          )}
                          {!n.read && (
                            <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0" />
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
                <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl overflow-hidden shadow-xl shadow-blue-950/40">
                  <div className="h-24 bg-gradient-to-r from-blue-900/80 via-[#111C38] to-sky-900/50 border-b border-[#1C2B4F]" />
                  <div className="px-5 pb-5">
                    <div className="flex items-end justify-between -mt-10 mb-3.5 gap-3">
                      <Avatar
                        user={viewedUser}
                        size="lg"
                        className="ring-4 ring-[#0B1224]"
                      />
                      <div className="flex items-center gap-2 pb-1">
                        {isViewingOwnProfile ? (
                          <button
                            type="button"
                            onClick={() => setIsEditProfileOpen(true)}
                            className="px-4 py-2 rounded-xl bg-[#050914] hover:bg-[#111C38] border border-[#1C2B4F] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                            Edit Profile
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleToggleFollow(viewedUser.uid)}
                            className={`px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                              isFollowingUid(viewedUser.uid)
                                ? 'bg-[#111C38] text-slate-200 hover:bg-[#16254A] border-[#1C2B4F]'
                                : 'bg-blue-600 text-white hover:bg-blue-500 border-sky-400/40'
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
                          <CheckCircle2 className="w-4 h-4 text-sky-400" />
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
                          <MapPin className="w-3.5 h-3.5 text-sky-400" />
                          {viewedUser.location}
                        </span>
                      )}
                      {viewedUser.favoriteDirector && (
                        <span className="inline-flex items-center gap-1">
                          <Clapperboard className="w-3.5 h-3.5 text-sky-400" />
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

                    <div className="grid grid-cols-4 gap-2 mt-5 pt-4 border-t border-[#1C2B4F]/80 text-center">
                      <div className="bg-[#050914]/75 rounded-xl py-2.5 border border-[#1C2B4F]/50">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {profileReviews.length}
                        </p>
                        <p className="text-[11px] text-slate-400">Reviews</p>
                      </div>
                      <div className="bg-[#050914]/75 rounded-xl py-2.5 border border-[#1C2B4F]/50">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {profileVideos.length}
                        </p>
                        <p className="text-[11px] text-slate-400">Reels</p>
                      </div>
                      <div className="bg-[#050914]/75 rounded-xl py-2.5 border border-[#1C2B4F]/50">
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {viewedUser.followersCount.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-slate-400">Followers</p>
                      </div>
                      <div className="bg-[#050914]/75 rounded-xl py-2.5 border border-[#1C2B4F]/50">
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
                  <div className="flex flex-wrap items-center gap-1 bg-[#0B1224] border border-[#1C2B4F] p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setProfileSection('reviews')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        profileSection === 'reviews'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Reviews ({profileReviews.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSection('reels')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        profileSection === 'reels'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Reels ({profileVideos.length})
                    </button>
                    {isViewingOwnProfile && (
                      <>
                        <button
                          type="button"
                          onClick={() => setProfileSection('watchlist')}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            profileSection === 'watchlist'
                              ? 'bg-blue-600 text-white'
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
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Bookmark className="w-3 h-3" />
                          Saved ({bookmarkedReviews.length})
                        </button>
                      </>
                    )}
                  </div>

                  {profileSection !== 'watchlist' && profileSection !== 'reels' && (
                    <div className="flex items-center gap-1 bg-[#0B1224] border border-[#1C2B4F] p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setProfileLayout('grid')}
                        className={`p-1.5 rounded-lg transition-colors ${
                          profileLayout === 'grid'
                            ? 'bg-[#111C38] text-sky-400'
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
                            ? 'bg-[#111C38] text-sky-400'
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
                {profileSection === 'reels' ? (
                  profileVideos.length === 0 ? (
                    <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-10 text-center space-y-3">
                      <VideoIcon className="w-8 h-8 text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-300">
                        No video reels uploaded yet
                      </p>
                      {isViewingOwnProfile && (
                        <button
                          type="button"
                          onClick={openVideoUploader}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                        >
                          Upload Video Reel
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {profileVideos.map((vid) => (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => setActiveTab('reels')}
                          className="group bg-[#0B1224] border border-[#1C2B4F] hover:border-sky-400/50 rounded-xl overflow-hidden text-left transition-colors"
                        >
                          <div className="relative aspect-video bg-[#050914] overflow-hidden">
                            {vid.posterUrl ? (
                              <img
                                src={vid.posterUrl}
                                alt={vid.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-[#111C38]">
                                <VideoIcon className="w-8 h-8 text-sky-400/60" />
                              </div>
                            )}
                            <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                              <div className="w-10 h-10 rounded-full bg-blue-600/90 flex items-center justify-center">
                                <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                              </div>
                            </div>
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="font-display text-sm font-semibold text-white line-clamp-1 group-hover:text-sky-400 transition-colors">
                              {vid.title}
                            </p>
                            <p className="text-xs text-slate-400 truncate">
                              {vid.filmTitle} · {vid.likesCount} likes
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )
                ) : isViewingOwnProfile && profileSection === 'watchlist' ? (
                  watchlistEntries.length === 0 ? (
                    <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-10 text-center space-y-2">
                      <FilmIcon className="w-8 h-8 text-sky-400/50 mx-auto" />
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
                            className="bg-[#0B1224] border border-[#1C2B4F] rounded-xl overflow-hidden flex flex-col"
                          >
                            <button
                              type="button"
                              onClick={() => setActiveFilmId(catalogFilm.id)}
                              className="aspect-[3/4] w-full overflow-hidden bg-[#050914]"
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
                                className="text-xs text-sky-400 hover:text-sky-300 pt-1"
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
                  <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-10 text-center space-y-2">
                    <Bookmark className="w-8 h-8 text-sky-400/50 mx-auto" />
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
                        className="group relative aspect-[3/4] rounded-xl overflow-hidden bg-[#0B1224] border border-[#1C2B4F] text-left focus:outline-none focus:ring-2 focus:ring-sky-400"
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
          {activeTab !== 'reels' && (
          <aside className="hidden xl:block w-80 shrink-0 space-y-5">
            <div className="sticky top-6 space-y-5">
              {/* Video Reels Spotlight */}
              <div className="bg-gradient-to-br from-[#0B1224] to-[#111C38] border border-[#1C2B4F] rounded-2xl p-4 space-y-3 shadow-lg shadow-blue-950/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <VideoIcon className="w-4 h-4 text-sky-400" />
                    <h3 className="font-display text-base font-semibold text-white">
                      Magic Blue Reels
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('reels')}
                    className="text-xs text-sky-400 hover:text-sky-300 font-medium"
                  >
                    Watch reels
                  </button>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Scroll vertically through scene studies, 35mm restorations, and community video clips.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('reels')}
                    className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                  >
                    Open Reel Feed
                  </button>
                  <button
                    type="button"
                    onClick={openVideoUploader}
                    className="py-2 px-3 rounded-xl bg-[#050914] hover:bg-[#111C38] border border-[#1C2B4F] text-sky-300 text-xs font-semibold transition-colors"
                  >
                    Upload
                  </button>
                </div>
              </div>

              {/* Featured Screenings */}
              <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-4 space-y-3.5">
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
                    className="text-xs text-sky-400 hover:text-sky-300 font-medium"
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
                        className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-[#050914]/80 transition-colors text-left group"
                      >
                        <div className="w-11 aspect-[3/4] rounded-md overflow-hidden border border-[#1C2B4F] shrink-0">
                          <FilmPosterImage
                            posterUrl={film.posterUrl}
                            title={film.title}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-sm font-semibold text-white group-hover:text-sky-400 truncate transition-colors">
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
              <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-white">Trending Topics</h3>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TRENDING_FILM_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => openHashtagSearch(tag)}
                      className="px-2.5 py-1 rounded-lg bg-[#050914] hover:bg-blue-600/20 border border-[#1C2B4F] hover:border-sky-400/40 text-xs text-slate-300 hover:text-sky-300 transition-colors"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Featured Cinephiles */}
              <div className="bg-[#0B1224] border border-[#1C2B4F] rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-white">Cinephiles to Follow</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFilter('people');
                      setSearchQuery('');
                      setActiveTab('search');
                    }}
                    className="text-xs text-sky-400 hover:text-sky-300 font-medium"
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
                            <p className="text-xs font-semibold text-white group-hover:text-sky-400 truncate transition-colors">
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
                              ? 'bg-[#111C38] text-slate-300 hover:bg-[#16254A] border-[#1C2B4F]'
                              : 'bg-blue-600/20 text-sky-300 hover:bg-blue-600 hover:text-white border-sky-400/35'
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
          )}
        </div>
      </div>

      {/* Floating Scroll-Up Button on Feed / Search / Profile */}
      {showScrollUp && activeTab !== 'reels' && (
        <button
          type="button"
          onClick={scrollToPageTop}
          className="fixed bottom-20 md:bottom-8 right-5 z-30 px-3.5 py-2.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-xs font-semibold shadow-xl shadow-blue-950/60 border border-sky-300/30 flex items-center gap-1.5 transition-all"
          aria-label="Scroll back to top"
        >
          <ArrowUp className="w-4 h-4" />
          <span>Scroll Up</span>
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#050914]/95 backdrop-blur-md border-t border-[#1C2B4F] px-2 py-1.5"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'home' ? 'text-sky-400' : 'text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium">Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reels')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'reels' ? 'text-sky-400' : 'text-slate-400'
            }`}
          >
            <VideoIcon className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium">Reels</span>
          </button>

          <button
            type="button"
            onClick={() => openComposerForFilm(null)}
            className="flex flex-col items-center py-1 rounded-xl text-white"
            aria-label="Log film review"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-sky-400 flex items-center justify-center shadow-lg shadow-blue-900/50">
              <Plus className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'search' ? 'text-sky-400' : 'text-slate-400'
            }`}
          >
            <Search className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium">Films</span>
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
                ? 'text-sky-400'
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

      {isVideoUploadOpen && (
        <UploadVideoModal
          films={allFilms}
          onClose={() => setIsVideoUploadOpen(false)}
          onPublish={handlePublishVideo}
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

      {activeCommentVideo && (
        <VideoDiscussionDrawer
          video={activeCommentVideo}
          comments={activeVideoComments}
          profiles={allProfiles}
          currentUid={uid}
          currentProfile={currentProfile}
          onClose={() => setActiveCommentVideoId(null)}
          onAddComment={handleAddVideoComment}
          onDeleteComment={handleDeleteVideoComment}
          onOpenProfile={openProfile}
          onRequestAuth={() => setIsAuthModalOpen(true)}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#0B1224] border border-sky-400/40 text-white text-xs sm:text-sm font-medium shadow-2xl shadow-blue-950/60 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
