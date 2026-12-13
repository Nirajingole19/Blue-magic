import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  Bookmark,
  Check,
  CheckCircle2,
  Clapperboard,
  Compass,
  Droplets,
  Edit3,
  Film as FilmIcon,
  Flag,
  Flame,
  Grid,
  Hash,
  Home,
  Image as ImageIcon,
  List,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  PenLine,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video as VideoIcon,
  Wand2,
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
  getDocs,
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
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isTransientOfflineError,
  OperationType,
} from './firebase';
import {
  CURATED_COMMENTS,
  CURATED_FILMS,
  CURATED_POST_COMMENTS,
  CURATED_POSTS,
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
  Conversation,
  DirectMessage,
  Film,
  FilmReview,
  ModerationReport,
  PostComment,
  ReviewComment,
  SocialPost,
  ThemeMode,
  VideoComment,
  WatchlistEntry,
} from './types/cinema';
import {
  dataUrlToBlob,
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
import { PostCard } from './components/PostCard';
import { FilmDetailModal } from './components/FilmDetailModal';
import { VideoReelFeed } from './components/VideoReelFeed';
import { AiStudioView } from './components/AiStudioView';
import { MessagesView } from './components/MessagesView';
import { AdminDashboardView } from './components/AdminDashboardView';
import {
  CreateHubModal,
  FollowersModal,
  PostDiscussionDrawer,
  ReportModal,
} from './components/SocialModals';
import {
  AuthModal,
  DiscussionDrawer,
  EditProfileModal,
  LogReviewModal,
  UploadVideoModal,
  VideoDiscussionDrawer,
} from './components/Modals';

const ADMIN_BOOTSTRAP_EMAIL = 'nirajingole646@gmail.com';

type AppTab =
  | 'home'
  | 'explore'
  | 'reels'
  | 'ai-studio'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'admin';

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
  // Theme state (Bobble default, toggleable to Midnight)
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('magic_blue_theme') === 'midnight' ? 'midnight' : 'bobble';
    } catch {
      return 'bobble';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    try {
      localStorage.setItem('magic_blue_theme', themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  // Auth & Profile state
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [firestoreProfiles, setFirestoreProfiles] = useState<Record<string, CinephileProfile>>({});

  // Catalog, Reviews, Posts & Social state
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

  // Community Posts state
  const [firestorePosts, setFirestorePosts] = useState<SocialPost[]>([]);
  const [editorialPosts, setEditorialPosts] = useState<SocialPost[]>(CURATED_POSTS);
  const [editorialPostComments, setEditorialPostComments] =
    useState<Record<string, PostComment[]>>(CURATED_POST_COMMENTS);
  const [editorialPostLikes, setEditorialPostLikes] = useState<Record<string, boolean>>({});
  const [firestorePostLikes, setFirestorePostLikes] = useState<Record<string, boolean>>({});
  const [activePostComments, setActivePostComments] = useState<PostComment[]>([]);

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

  // Messages & Admin state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [feedMode, setFeedMode] = useState<'following' | 'discover'>('discover');
  const [feedTypeFilter, setFeedTypeFilter] = useState<'all' | 'posts' | 'reviews'>('all');
  const [viewedProfileUid, setViewedProfileUid] = useState<string>('editorial_clara');
  const [profileSection, setProfileSection] = useState<
    'posts' | 'reviews' | 'reels' | 'watchlist' | 'bookmarks'
  >('posts');
  const [profileLayout, setProfileLayout] = useState<'grid' | 'list'>('list');
  const [showScrollUp, setShowScrollUp] = useState(false);

  // Explore / Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<
    'all' | 'creators' | 'trending' | 'films' | 'reviews'
  >('all');

  // Modals & UI feedback
  const [isCreateHubOpen, setIsCreateHubOpen] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isVideoUploadOpen, setIsVideoUploadOpen] = useState(false);
  const [composerInitialFilm, setComposerInitialFilm] = useState<Film | null>(null);
  const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [activeFilmId, setActiveFilmId] = useState<string | null>(null);
  const [activeCommentReviewId, setActiveCommentReviewId] = useState<string | null>(null);
  const [activeCommentPostId, setActiveCommentPostId] = useState<string | null>(null);
  const [activeCommentVideoId, setActiveCommentVideoId] = useState<string | null>(null);
  const [followersModal, setFollowersModal] = useState<{
    mode: 'followers' | 'following';
    user: CinephileProfile;
  } | null>(null);
  const [followersModalUsers, setFollowersModalUsers] = useState<CinephileProfile[]>([]);
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'post' | 'review' | 'video' | 'user';
    targetId: string;
    targetLabel: string;
    targetAuthorUid?: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Feed loading & pagination
  const [isFeedLoading, setIsFeedLoading] = useState(false);
  const [visibleCount, setVisibleCount] = useState(8);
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
        setIsAdminDoc(false);
        return;
      }

      try {
        const [profileSnap, adminSnap] = await Promise.all([
          getDoc(doc(db, 'publicProfiles', user.uid)),
          getDoc(doc(db, 'admins', user.uid)).catch(() => null),
        ]);
        setIsAdminDoc(Boolean(adminSnap?.exists()));

        if (!profileSnap.exists()) {
          setNeedsOnboarding(true);
          setIsAuthModalOpen(true);
        } else {
          setNeedsOnboarding(false);
          setViewedProfileUid(user.uid);
        }
      } catch (err) {
        if (isTransientOfflineError(err)) {
          showToast('Connection paused — retrying cloud sync automatically.');
          return;
        }
        handleFirestoreError(err, OperationType.GET, `publicProfiles/${user.uid}`);
      }
    });
    return unsub;
  }, []);

  const isAdmin = useMemo(() => {
    if (!fbUser) return false;
    const isBootstrap =
      Boolean(fbUser.emailVerified) &&
      (fbUser.email || '').toLowerCase() === ADMIN_BOOTSTRAP_EMAIL;
    return isBootstrap || isAdminDoc;
  }, [fbUser, isAdminDoc]);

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
            suspended: Boolean(data.suspended),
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

    const postsQuery = query(
      collection(db, 'posts'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsubPosts = onSnapshot(
      postsQuery,
      (snap) => {
        const next: SocialPost[] = snap.docs.map((d) => {
          const data = d.data();
          const createdMs = tsToMs(data.createdAt);
          return {
            id: d.id,
            authorUid: data.authorUid,
            mediaType: (data.mediaType || 'photo') as 'photo' | 'video' | 'text',
            caption: data.caption || '',
            filmTitle: data.filmTitle || '',
            mediaUrl: data.mediaUrl || '',
            posterUrl: data.posterUrl || '',
            hasLocalMedia: Boolean(data.hasLocalMedia),
            isAiGenerated: Boolean(data.isAiGenerated),
            aiPrompt: data.aiPrompt || '',
            tags: Array.isArray(data.tags) ? data.tags : [],
            likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
            commentsCount: typeof data.commentsCount === 'number' ? data.commentsCount : 0,
            sharesCount: typeof data.sharesCount === 'number' ? data.sharesCount : 0,
            createdAtLabel: formatRelativeTime(createdMs),
            createdAtMs: createdMs,
            isEditorial: false,
          };
        });
        setFirestorePosts(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'posts')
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
      unsubPosts();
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
      setFirestorePostLikes({});
      setFirestoreVideoLikes({});
      setConversations([]);
      setDirectMessages([]);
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
              type: data.type as 'like' | 'comment' | 'follow' | 'message',
              reviewId: data.reviewId,
              postId: data.postId,
              videoId: data.videoId,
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

    const convQ = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', uid),
      limit(50)
    );
    const unsubConvs = onSnapshot(
      convQ,
      (snap) => {
        const next: Conversation[] = snap.docs
          .map((d) => {
            const data = d.data();
            const updatedMs = tsToMs(data.updatedAt);
            return {
              id: data.id || d.id,
              participants: Array.isArray(data.participants) ? data.participants : [],
              lastMessage: data.lastMessage || '',
              lastSenderUid: data.lastSenderUid || '',
              createdAtMs: tsToMs(data.createdAt),
              updatedAtMs: updatedMs,
              updatedAtLabel: formatRelativeTime(updatedMs),
            };
          })
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setConversations(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'conversations')
    );

    return () => {
      unsubWatchlist();
      unsubBookmarks();
      unsubFollowing();
      unsubNotif();
      unsubConvs();
    };
  }, [authReady, uid]);

  // Active Direct Messages Listener
  useEffect(() => {
    if (!authReady || !uid || !activeConversationId) {
      setDirectMessages([]);
      return;
    }

    const msgQ = query(
      collection(db, 'conversations', activeConversationId, 'messages'),
      where('conversationId', '==', activeConversationId),
      limit(100)
    );
    const unsub = onSnapshot(
      msgQ,
      (snap) => {
        const next: DirectMessage[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ms = tsToMs(data.createdAt);
            return {
              id: data.id || d.id,
              conversationId: data.conversationId,
              senderUid: data.senderUid,
              text: data.text,
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setDirectMessages(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `conversations/${activeConversationId}/messages`
        )
    );
    return unsub;
  }, [authReady, uid, activeConversationId]);

  // Admin Reports Listener
  useEffect(() => {
    if (!authReady || !uid || !isAdmin) {
      setReports([]);
      return;
    }
    const reportsQ = query(collection(db, 'reports'), limit(50));
    const unsub = onSnapshot(
      reportsQ,
      (snap) => {
        const next: ModerationReport[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ms = tsToMs(data.createdAt);
            return {
              id: data.id || d.id,
              reporterUid: data.reporterUid,
              targetType: data.targetType,
              targetId: data.targetId,
              targetLabel: data.targetLabel || '',
              targetAuthorUid: data.targetAuthorUid || '',
              reason: data.reason,
              status: data.status,
              adminNote: data.adminNote || '',
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setReports(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );
    return unsub;
  }, [authReady, uid, isAdmin]);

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
        if (isTransientOfflineError(err)) return;
        handleFirestoreError(err, OperationType.GET, 'reviews/*/likes');
      }
    };

    void checkLikes();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, firestoreReviews]);

  // Check per-post likes for signed-in user on visible Firestore posts
  useEffect(() => {
    if (!authReady || !uid || firestorePosts.length === 0) return;
    let cancelled = false;

    const checkPostLikes = async () => {
      try {
        const checks = await Promise.all(
          firestorePosts.slice(0, 30).map(async (post) => {
            const likeSnap = await getDoc(doc(db, 'posts', post.id, 'likes', uid));
            return [post.id, likeSnap.exists()] as const;
          })
        );
        if (!cancelled) {
          setFirestorePostLikes(Object.fromEntries(checks));
        }
      } catch (err) {
        if (isTransientOfflineError(err)) return;
        handleFirestoreError(err, OperationType.GET, 'posts/*/likes');
      }
    };

    void checkPostLikes();
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, firestorePosts]);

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
        if (isTransientOfflineError(err)) return;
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

  const allPosts = useMemo<SocialPost[]>(() => {
    return [...firestorePosts, ...editorialPosts].sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );
  }, [firestorePosts, editorialPosts]);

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

  // Post Discussion Drawer Listener
  const activeCommentPost = useMemo(
    () => allPosts.find((p) => p.id === activeCommentPostId) || null,
    [allPosts, activeCommentPostId]
  );

  useEffect(() => {
    if (!activeCommentPost) {
      setActivePostComments([]);
      return;
    }

    if (activeCommentPost.isEditorial) {
      setActivePostComments(editorialPostComments[activeCommentPost.id] || []);
      return;
    }

    const commentsQ = query(
      collection(db, 'posts', activeCommentPost.id, 'comments'),
      where('postId', '==', activeCommentPost.id),
      limit(50)
    );
    const unsub = onSnapshot(
      commentsQ,
      (snap) => {
        const next: PostComment[] = snap.docs
          .map((d) => {
            const data = d.data();
            const ms = tsToMs(data.createdAt);
            return {
              id: d.id,
              postId: data.postId,
              authorUid: data.authorUid,
              text: data.text,
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setActivePostComments(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `posts/${activeCommentPost.id}/comments`
        )
    );
    return unsub;
  }, [activeCommentPost, editorialPostComments]);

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
    const graphRef = doc(db, 'follows', `${uid}__${targetUid}`);
    const myProfileRef = doc(db, 'publicProfiles', uid);
    const targetProfileRef = doc(db, 'publicProfiles', targetUid);

    if (alreadyFollowing) {
      batch.delete(edgeRef);
      batch.delete(graphRef);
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
      batch.set(graphRef, {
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
        message: 'started following your profile',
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

  // --- Social Posts (Photo, Text, AI Studio) Mutations ---
  const handlePublishPhotoPost = async (payload: {
    file: File | null;
    imageUrl: string;
    caption: string;
    filmTitle: string;
  }) => {
    if (!requireSignedInProfile() || !uid) return;
    if (currentProfile?.suspended) {
      showToast('Your account is currently suspended');
      return;
    }

    const postId = `post_${uid.slice(0, 8)}_${Date.now()}`;
    const hasLocalMedia = Boolean(payload.file);

    if (payload.file) {
      await saveLocalVideoBlob(postId, payload.file);
    }

    const tags = extractHashtags(payload.caption);
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', postId), {
      authorUid: uid,
      mediaType: 'photo',
      caption: payload.caption.slice(0, 1200),
      filmTitle: payload.filmTitle.slice(0, 140),
      mediaUrl: payload.imageUrl.slice(0, 500),
      posterUrl: '',
      hasLocalMedia,
      isAiGenerated: false,
      tags,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setActiveTab('home');
      setFeedMode('discover');
      showToast('Photo post published');
    } catch (err) {
      if (hasLocalMedia) {
        await removeLocalVideoBlob(postId);
      }
      handleFirestoreError(err, OperationType.WRITE, `posts/${postId}`);
    }
  };

  const handleTogglePostLike = async (post: SocialPost) => {
    if (post.isEditorial) {
      const nextLiked = !editorialPostLikes[post.id];
      setEditorialPostLikes((prev) => ({ ...prev, [post.id]: nextLiked }));
      setEditorialPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                likesCount: nextLiked ? p.likesCount + 1 : Math.max(0, p.likesCount - 1),
              }
            : p
        )
      );
      return;
    }

    if (!requireSignedInProfile() || !uid) return;
    const alreadyLiked = Boolean(firestorePostLikes[post.id]);
    const batch = writeBatch(db);
    const likeRef = doc(db, 'posts', post.id, 'likes', uid);
    const postRef = doc(db, 'posts', post.id);

    if (alreadyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: Math.max(0, post.likesCount - 1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        uid,
        postId: post.id,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: post.likesCount + 1,
        updatedAt: serverTimestamp(),
      });
      if (post.authorUid !== uid && !CURATED_PROFILES[post.authorUid]) {
        const notifRef = doc(db, 'notifications', `notif_plike_${uid}_${Date.now()}`);
        batch.set(notifRef, {
          recipientUid: post.authorUid,
          actorUid: uid,
          type: 'like',
          postId: post.id,
          message: `liked your post${post.filmTitle ? ` about ${post.filmTitle}` : ''}`.slice(0, 240),
          read: false,
          createdAt: serverTimestamp(),
        });
      }
    }

    setFirestorePostLikes((prev) => ({ ...prev, [post.id]: !alreadyLiked }));
    try {
      await batch.commit();
    } catch (err) {
      setFirestorePostLikes((prev) => ({ ...prev, [post.id]: alreadyLiked }));
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/likes/${uid}`);
    }
  };

  const handleAddPostComment = async (post: SocialPost, text: string) => {
    if (!requireSignedInProfile() || !uid) return;

    if (post.isEditorial) {
      const newComment: PostComment = {
        id: `ed_pc_${Date.now()}`,
        postId: post.id,
        authorUid: uid,
        text,
        createdAtLabel: 'Just now',
        createdAtMs: Date.now(),
      };
      setEditorialPostComments((prev) => ({
        ...prev,
        [post.id]: [...(prev[post.id] || []), newComment],
      }));
      setEditorialPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, commentsCount: p.commentsCount + 1 } : p
        )
      );
      showToast('Comment posted');
      return;
    }

    const commentId = `pc_${uid.slice(0, 8)}_${Date.now()}`;
    const batch = writeBatch(db);
    batch.set(doc(db, 'posts', post.id, 'comments', commentId), {
      postId: post.id,
      authorUid: uid,
      text: text.slice(0, 600),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'posts', post.id), {
      commentsCount: post.commentsCount + 1,
      updatedAt: serverTimestamp(),
    });

    if (post.authorUid !== uid && !CURATED_PROFILES[post.authorUid]) {
      batch.set(doc(db, 'notifications', `notif_pcomm_${uid}_${Date.now()}`), {
        recipientUid: post.authorUid,
        actorUid: uid,
        type: 'comment',
        postId: post.id,
        message: `commented on your post`.slice(0, 240),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast('Comment posted');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/comments/${commentId}`);
    }
  };

  const handleDeletePostComment = async (post: SocialPost, commentId: string) => {
    if (!uid) return;

    if (post.isEditorial) {
      setEditorialPostComments((prev) => ({
        ...prev,
        [post.id]: (prev[post.id] || []).filter((c) => c.id !== commentId),
      }));
      setEditorialPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, commentsCount: Math.max(0, p.commentsCount - 1) }
            : p
        )
      );
      showToast('Comment deleted');
      return;
    }

    const batch = writeBatch(db);
    batch.delete(doc(db, 'posts', post.id, 'comments', commentId));
    batch.update(doc(db, 'posts', post.id), {
      commentsCount: Math.max(0, post.commentsCount - 1),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      showToast('Comment deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}/comments/${commentId}`);
    }
  };

  const handleSharePost = async (post: SocialPost) => {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    await copyToClipboard(shareUrl);
    showToast('Post link copied');

    if (post.isEditorial) {
      setEditorialPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, sharesCount: p.sharesCount + 1 } : p))
      );
      return;
    }

    if (fbUser && !needsOnboarding) {
      try {
        await updateDoc(doc(db, 'posts', post.id), {
          sharesCount: post.sharesCount + 1,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-fatal if share count update is skipped
      }
    }
  };

  const handleDeletePost = async (post: SocialPost) => {
    if (!uid || post.isEditorial) return;
    try {
      await deleteDoc(doc(db, 'posts', post.id));
      if (post.hasLocalMedia) {
        await removeLocalVideoBlob(post.id);
      }
      showToast('Post deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `posts/${post.id}`);
    }
  };

  // --- AI Studio Community Publishing ---
  const handleShareAiImageToFeed = async (payload: {
    dataUrl: string;
    prompt: string;
    caption: string;
    filmTitle?: string;
  }) => {
    if (!requireSignedInProfile() || !uid) return;
    const postId = `aipost_${uid.slice(0, 8)}_${Date.now()}`;
    const blob = dataUrlToBlob(payload.dataUrl);
    await saveLocalVideoBlob(postId, blob);

    const tags = extractHashtags(payload.caption);
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'posts', postId), {
        authorUid: uid,
        mediaType: 'photo',
        caption: payload.caption.slice(0, 1200),
        filmTitle: (payload.filmTitle || 'AI Studio').slice(0, 140),
        mediaUrl: '',
        posterUrl: '',
        hasLocalMedia: true,
        isAiGenerated: true,
        aiPrompt: payload.prompt.slice(0, 400),
        tags,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setActiveTab('home');
      setFeedMode('discover');
      showToast('AI image shared to Home feed');
    } catch (err) {
      await removeLocalVideoBlob(postId);
      handleFirestoreError(err, OperationType.WRITE, `posts/${postId}`);
    }
  };

  const handleShareAiVideoToReels = async (payload: {
    dataUrl: string;
    prompt: string;
    title: string;
    caption: string;
  }) => {
    if (!requireSignedInProfile() || !uid) return;
    const ts = Date.now();
    const videoId = `aivid_${uid.slice(0, 8)}_${ts}`;
    const postId = `aipost_${uid.slice(0, 8)}_${ts}`;
    const isDataUrl = payload.dataUrl.startsWith('data:');

    if (isDataUrl) {
      const blob = dataUrlToBlob(payload.dataUrl);
      await saveLocalVideoBlob(videoId, blob);
      await saveLocalVideoBlob(postId, blob);
    }

    const tags = extractHashtags(payload.caption);
    const remoteUrl = isDataUrl ? '' : payload.dataUrl.slice(0, 500);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'videos', videoId), {
        authorUid: uid,
        title: payload.title.slice(0, 140),
        filmTitle: 'AI Studio Cinema',
        director: currentProfile?.displayName || 'AI Director',
        caption: payload.caption.slice(0, 600),
        tags,
        videoUrl: remoteUrl,
        posterUrl: '',
        hasLocalBlob: isDataUrl,
        durationSec: 6,
        aspectLabel: 'AI Studio Reel',
        likesCount: 0,
        commentsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'posts', postId), {
        authorUid: uid,
        mediaType: 'video',
        caption: payload.caption.slice(0, 1200),
        filmTitle: payload.title.slice(0, 140),
        mediaUrl: remoteUrl,
        posterUrl: '',
        hasLocalMedia: isDataUrl,
        isAiGenerated: true,
        aiPrompt: payload.prompt.slice(0, 400),
        tags,
        likesCount: 0,
        commentsCount: 0,
        sharesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setActiveTab('reels');
      showToast('AI video published to Reels & Feed');
    } catch (err) {
      if (isDataUrl) {
        await removeLocalVideoBlob(videoId);
        await removeLocalVideoBlob(postId);
      }
      handleFirestoreError(err, OperationType.WRITE, `videos/${videoId}`);
    }
  };

  // --- Private Conversations & Direct Messages ---
  const handleStartConversation = async (targetUid: string) => {
    if (!requireSignedInProfile() || !uid) return;
    if (targetUid === uid || CURATED_PROFILES[targetUid]) return;

    const convId = [uid, targetUid].sort().join('__');
    const existing = conversations.find((c) => c.id === convId);
    if (existing) {
      setActiveConversationId(convId);
      setActiveTab('messages');
      return;
    }

    try {
      const convRef = doc(db, 'conversations', convId);
      const snap = await getDoc(convRef);
      if (!snap.exists()) {
        const batch = writeBatch(db);
        batch.set(convRef, {
          id: convId,
          participants: [uid, targetUid].sort(),
          lastMessage: '',
          lastSenderUid: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
      setActiveConversationId(convId);
      setActiveTab('messages');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
    }
  };

  const handleSendDirectMessage = async (conversationId: string, text: string) => {
    if (!requireSignedInProfile() || !uid) return;
    const conv = conversations.find((c) => c.id === conversationId);
    const msgId = `dm_${uid.slice(0, 8)}_${Date.now()}`;
    const cleanText = text.slice(0, 1000);

    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', conversationId, 'messages', msgId), {
      id: msgId,
      conversationId,
      senderUid: uid,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'conversations', conversationId), {
      lastMessage: cleanText.slice(0, 500),
      lastSenderUid: uid,
      updatedAt: serverTimestamp(),
    });

    const recipientUid = conv?.participants.find((p) => p !== uid);
    if (recipientUid && !CURATED_PROFILES[recipientUid]) {
      batch.set(doc(db, 'notifications', `notif_dm_${uid}_${Date.now()}`), {
        recipientUid,
        actorUid: uid,
        type: 'message',
        message: 'sent you a private message',
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `conversations/${conversationId}/messages/${msgId}`
      );
    }
  };

  const handleDeleteDirectMessage = async (conversationId: string, messageId: string) => {
    if (!uid) return;
    try {
      await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `conversations/${conversationId}/messages/${messageId}`
      );
    }
  };

  // --- Followers / Following Modal Loader ---
  const openFollowersModal = async (
    mode: 'followers' | 'following',
    targetUser: CinephileProfile
  ) => {
    setFollowersModal({ mode, user: targetUser });
    setFollowersModalUsers([]);

    if (targetUser.isEditorial) {
      const list = Object.values(allProfiles).filter((p) => {
        if (p.uid === targetUser.uid) return false;
        if (mode === 'followers' && p.uid === uid && editorialFollows[targetUser.uid]) {
          return true;
        }
        return p.isEditorial;
      });
      setFollowersModalUsers(list);
      return;
    }

    try {
      const field = mode === 'followers' ? 'targetUid' : 'followerUid';
      const snap = await getDocs(
        query(collection(db, 'follows'), where(field, '==', targetUser.uid), limit(50))
      );
      const uids = snap.docs.map((d) =>
        mode === 'followers' ? String(d.data().followerUid) : String(d.data().targetUid)
      );
      const resolved = uids
        .map((id) => allProfiles[id])
        .filter((p): p is CinephileProfile => Boolean(p));
      setFollowersModalUsers(resolved);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'follows');
    }
  };

  // --- Reporting & Admin Moderation ---
  const openReportDialog = (target: {
    targetType: 'post' | 'review' | 'video' | 'user';
    targetId: string;
    targetLabel: string;
    targetAuthorUid?: string;
  }) => {
    if (!requireSignedInProfile()) return;
    setReportTarget(target);
  };

  const handleSubmitReport = async (reason: string) => {
    if (!requireSignedInProfile() || !uid || !reportTarget) return;
    const reportId = `rep_${uid.slice(0, 8)}_${Date.now()}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'reports', reportId), {
        id: reportId,
        reporterUid: uid,
        targetType: reportTarget.targetType,
        targetId: reportTarget.targetId,
        targetLabel: reportTarget.targetLabel.slice(0, 140),
        targetAuthorUid: reportTarget.targetAuthorUid || '',
        reason: reason.slice(0, 300),
        status: 'open',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      showToast('Report submitted to moderators');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reports/${reportId}`);
    }
  };

  const handleToggleVerifyUser = async (profile: CinephileProfile) => {
    if (!isAdmin || profile.isEditorial) return;
    try {
      await updateDoc(doc(db, 'publicProfiles', profile.uid), {
        verified: !profile.verified,
        updatedAt: serverTimestamp(),
      });
      showToast(
        profile.verified
          ? `Removed verification from @${profile.username}`
          : `Verified @${profile.username}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${profile.uid}`);
    }
  };

  const handleToggleSuspendUser = async (profile: CinephileProfile) => {
    if (!isAdmin || profile.isEditorial || profile.uid === uid) return;
    try {
      await updateDoc(doc(db, 'publicProfiles', profile.uid), {
        suspended: !profile.suspended,
        updatedAt: serverTimestamp(),
      });
      showToast(
        profile.suspended
          ? `Restored @${profile.username}`
          : `Suspended @${profile.username}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicProfiles/${profile.uid}`);
    }
  };

  const handleUpdateReportStatus = async (
    report: ModerationReport,
    status: 'resolved' | 'dismissed',
    note = ''
  ) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'reports', report.id), {
        status,
        adminNote: note.slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      showToast(`Report marked ${status}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
    }
  };

  const handleDeleteReportedTarget = async (report: ModerationReport) => {
    if (!isAdmin) return;
    try {
      if (report.targetType === 'post') {
        await deleteDoc(doc(db, 'posts', report.targetId)).catch(() => undefined);
        await removeLocalVideoBlob(report.targetId).catch(() => undefined);
      } else if (report.targetType === 'review') {
        await deleteDoc(doc(db, 'reviews', report.targetId)).catch(() => undefined);
      } else if (report.targetType === 'video') {
        await deleteDoc(doc(db, 'videos', report.targetId)).catch(() => undefined);
        await removeLocalVideoBlob(report.targetId).catch(() => undefined);
      }
      await updateDoc(doc(db, 'reports', report.id), {
        status: 'resolved',
        adminNote: 'Content removed by admin',
        updatedAt: serverTimestamp(),
      });
      showToast('Reported content removed & report resolved');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${report.id}`);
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
      if (video.authorUid !== uid && !CURATED_PROFILES[video.authorUid]) {
        batch.set(doc(db, 'notifications', `notif_vlike_${uid}_${Date.now()}`), {
          recipientUid: video.authorUid,
          actorUid: uid,
          type: 'like',
          videoId: video.id,
          message: `liked your reel "${video.title}"`.slice(0, 240),
          read: false,
          createdAt: serverTimestamp(),
        });
      }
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
    if (video.authorUid !== uid && !CURATED_PROFILES[video.authorUid]) {
      batch.set(doc(db, 'notifications', `notif_vcomm_${uid}_${Date.now()}`), {
        recipientUid: video.authorUid,
        actorUid: uid,
        type: 'comment',
        videoId: video.id,
        message: `commented on your reel "${video.title}"`.slice(0, 240),
        read: false,
        createdAt: serverTimestamp(),
      });
    }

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

  // --- Unified Home Feed & Infinite Scroll ---
  const feedItems = useMemo(() => {
    type FeedEntry =
      | { kind: 'post'; id: string; data: SocialPost; score: number; createdAtMs: number }
      | { kind: 'review'; id: string; data: FilmReview; score: number; createdAtMs: number };

    const postEntries: FeedEntry[] = allPosts
      .filter((p) => {
        if (feedMode === 'following') {
          return (uid !== null && p.authorUid === uid) || isFollowingUid(p.authorUid);
        }
        return true;
      })
      .map((p) => ({
        kind: 'post',
        id: `p_${p.id}`,
        data: p,
        score: p.likesCount + p.commentsCount * 3 + p.sharesCount * 2 + (p.isEditorial ? 0 : 40),
        createdAtMs: p.createdAtMs,
      }));

    const reviewEntries: FeedEntry[] = allReviews
      .filter((r) => {
        if (feedMode === 'following') {
          return (uid !== null && r.authorUid === uid) || isFollowingUid(r.authorUid);
        }
        return true;
      })
      .map((r) => ({
        kind: 'review',
        id: `r_${r.id}`,
        data: r,
        score: r.likesCount + r.commentsCount * 3 + (r.isEditorial ? 0 : 35),
        createdAtMs: r.createdAtMs,
      }));

    const combined =
      feedTypeFilter === 'posts'
        ? postEntries
        : feedTypeFilter === 'reviews'
          ? reviewEntries
          : [...postEntries, ...reviewEntries];

    if (feedMode === 'following') {
      return combined.sort((a, b) => b.createdAtMs - a.createdAtMs);
    }

    return combined.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.createdAtMs - a.createdAtMs;
    });
  }, [allPosts, allReviews, feedMode, feedTypeFilter, uid, isFollowingUid]);

  const displayedFeedItems = feedItems.slice(0, visibleCount);
  const hasMoreFeedItems = visibleCount < feedItems.length;

  const switchFeedMode = (nextMode: 'following' | 'discover') => {
    if (nextMode === feedMode) return;
    setFeedMode(nextMode);
    setVisibleCount(8);
    setIsFeedLoading(true);
    setTimeout(() => setIsFeedLoading(false), 220);
  };

  const handleLoadMore = useCallback(() => {
    if (isLoadingMore || !hasMoreFeedItems) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleCount((prev) => prev + 6);
      setIsLoadingMore(false);
    }, 300);
  }, [isLoadingMore, hasMoreFeedItems]);

  useEffect(() => {
    if (activeTab !== 'home' || !hasMoreFeedItems) return;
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
  }, [activeTab, hasMoreFeedItems, handleLoadMore]);

  // --- Navigation & Search Helpers ---
  const openProfile = (targetUid: string) => {
    setViewedProfileUid(targetUid);
    const hasPosts = allPosts.some((p) => p.authorUid === targetUid);
    setProfileSection(hasPosts ? 'posts' : 'reviews');
    setActiveTab('profile');
  };

  const openHashtagSearch = (tag: string) => {
    setSearchQuery(`#${tag}`);
    setSearchFilter('trending');
    setActiveTab('explore');
  };

  const openCreateHub = () => {
    if (!requireSignedInProfile()) return;
    setIsCreateHubOpen(true);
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

    const creators = Object.values(allProfiles)
      .filter((u) => {
        if (u.uid === uid) return false;
        if (!q) return true;
        return (
          u.username.toLowerCase().includes(cleanTag) ||
          u.displayName.toLowerCase().includes(cleanTag) ||
          (u.favoriteDirector || '').toLowerCase().includes(cleanTag) ||
          u.bio.toLowerCase().includes(cleanTag)
        );
      })
      .sort((a, b) => b.followersCount - a.followersCount);

    const trendingPosts = allPosts
      .filter((p) => {
        if (!q) return true;
        return (
          p.caption.toLowerCase().includes(q) ||
          (p.filmTitle || '').toLowerCase().includes(q) ||
          p.tags.some((t) => t.toLowerCase().includes(cleanTag))
        );
      })
      .sort(
        (a, b) =>
          b.likesCount +
          b.commentsCount * 2 +
          b.sharesCount * 2 -
          (a.likesCount + a.commentsCount * 2 + a.sharesCount * 2)
      );

    const reviews = allReviews.filter((r) => {
      if (!q) return true;
      return (
        r.filmTitle.toLowerCase().includes(q) ||
        r.filmDirector.toLowerCase().includes(q) ||
        r.reviewText.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(cleanTag))
      );
    });

    return { films, creators, trendingPosts, reviews };
  }, [searchQuery, allFilms, allProfiles, allPosts, allReviews, uid]);

  // Profile View Data
  const viewedUser = allProfiles[viewedProfileUid] || currentProfile || CURATED_PROFILES.editorial_clara;
  const isViewingOwnProfile = uid !== null && viewedUser.uid === uid;
  const profilePosts = useMemo(
    () => allPosts.filter((p) => p.authorUid === viewedUser.uid),
    [allPosts, viewedUser.uid]
  );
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

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'open').length,
    [reports]
  );

  const suggestedCinephiles = useMemo(
    () =>
      Object.values(allProfiles)
        .filter((u) => u.uid !== uid)
        .slice(0, 4),
    [allProfiles, uid]
  );

  const navItems: {
    id: AppTab;
    label: string;
    icon: typeof Home;
    badge?: number;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'reels', label: 'Reels', icon: VideoIcon, badge: allVideos.length },
    { id: 'ai-studio', label: 'AI Studio', icon: Wand2 },
    {
      id: 'messages',
      label: 'Messages',
      icon: MessageSquare,
      badge: conversations.length > 0 ? conversations.length : undefined,
    },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
    { id: 'profile', label: 'Profile', icon: User },
    ...(isAdmin
      ? [
          {
            id: 'admin' as AppTab,
            label: 'Admin',
            icon: ShieldCheck,
            badge: openReportsCount > 0 ? openReportsCount : undefined,
          },
        ]
      : []),
  ];

  const defaultDisplayName = fbUser?.displayName || 'Cinephile';
  const defaultUsername = (fbUser?.email?.split('@')[0] || fbUser?.displayName || 'cinephile')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);

  return (
    <div className="relative min-h-screen bg-[#050914] bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.20),transparent_60%)] text-slate-100 font-sans selection:bg-sky-500/30 selection:text-sky-200 overflow-x-hidden">
      {/* Ambient Bobble Floating Orbs */}
      {themeMode === 'bobble' && activeTab !== 'reels' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        >
          <div className="animate-bobble-a absolute -top-24 -left-20 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl" />
          <div className="animate-bobble-b absolute top-1/3 -right-24 w-[28rem] h-[28rem] rounded-full bg-sky-400/15 blur-3xl" />
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bobble-sidebar border-r border-[#1C2B4F] flex-col justify-between p-4 z-30 overflow-y-auto">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-2.5 group text-left min-w-0"
            >
              <img
                src="/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png"
                alt="Magic Blue"
                className="w-10 h-10 rounded-2xl object-cover shadow-lg shadow-blue-900/50 group-hover:scale-105 transition-transform shrink-0"
              />
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold text-white tracking-tight truncate">
                  Magic Blue
                </span>
                <span className="block text-[10px] text-sky-400 font-medium truncate">
                  {themeMode === 'bobble' ? 'Bobble Edition' : 'Midnight Cinema'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setThemeMode((m) => (m === 'bobble' ? 'midnight' : 'bobble'))
              }
              title={
                themeMode === 'bobble'
                  ? 'Switch to Midnight Theme'
                  : 'Switch to Bobble Theme'
              }
              aria-label="Toggle theme"
              className="bobble-btn p-2 bg-[#0B1224] border border-[#1C2B4F] hover:border-sky-400/50 text-sky-300 shrink-0"
            >
              {themeMode === 'bobble' ? (
                <Droplets className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          <nav className="space-y-1" aria-label="Main navigation">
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
                  className={`bobble-btn w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold border whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-blue-600/25 text-sky-200 border-sky-400/40 shadow-sm shadow-blue-950/50'
                      : 'text-slate-300 hover:bg-[#0B1224]/80 hover:text-white border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                        item.id === 'notifications'
                          ? 'bg-blue-600 text-white'
                          : item.id === 'admin'
                            ? 'bg-amber-500 text-slate-950'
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

          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={openCreateHub}
              className="bobble-btn w-full py-2.5 px-4 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Create Post</span>
            </button>

            <button
              type="button"
              onClick={openVideoUploader}
              className="bobble-btn w-full py-2 px-4 bg-[#0B1224]/90 hover:bg-[#111C38] border border-[#1C2B4F] hover:border-sky-400/50 text-sky-300 font-semibold text-xs flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Video Reel</span>
            </button>
          </div>
        </div>

        {/* Account Footer */}
        <div className="pt-3 mt-3 border-t border-[#1C2B4F]">
          {currentProfile ? (
            <div className="flex items-center gap-2.5 p-2 rounded-2xl hover:bg-[#0B1224] transition-colors">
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
                className="p-2 rounded-lg text-slate-400 hover:text-sky-400 hover:bg-[#111C38] transition-colors shrink-0"
                aria-label="Account options"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="bobble-btn w-full py-2.5 px-3.5 bg-[#0B1224] hover:bg-[#111C38] border border-[#1C2B4F] text-sm font-semibold text-white flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4 text-sky-400" />
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      {activeTab !== 'reels' && (
        <header className="md:hidden sticky top-0 z-30 bobble-sidebar border-b border-[#1C2B4F] px-3 py-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2 min-w-0 shrink-0"
          >
            <img
              src="/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png"
              alt="Magic Blue"
              className="w-8 h-8 rounded-xl object-cover shadow shadow-blue-900/50 shrink-0"
            />
            <span className="font-display font-bold text-base text-white tracking-tight whitespace-nowrap">
              Magic Blue
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai-studio')}
              className={`bobble-btn p-2 border ${
                activeTab === 'ai-studio'
                  ? 'bg-blue-600 text-white border-sky-400'
                  : 'bg-[#0B1224] border-[#1C2B4F] text-sky-300'
              }`}
              aria-label="AI Studio"
              title="AI Studio"
            >
              <Wand2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className={`bobble-btn p-2 border ${
                activeTab === 'messages'
                  ? 'bg-blue-600 text-white border-sky-400'
                  : 'bg-[#0B1224] border-[#1C2B4F] text-slate-200'
              }`}
              aria-label="Messages"
              title="Messages"
            >
              <MessageSquare className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              className={`relative bobble-btn p-2 border ${
                activeTab === 'notifications'
                  ? 'bg-blue-600 text-white border-sky-400'
                  : 'bg-[#0B1224] border-[#1C2B4F] text-slate-200'
              }`}
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-400 text-[10px] font-mono font-bold text-slate-950 flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className={`bobble-btn p-2 border ${
                  activeTab === 'admin'
                    ? 'bg-blue-600 text-white border-sky-400'
                    : 'bg-[#0B1224] border-[#1C2B4F] text-amber-300'
                }`}
                aria-label="Admin Console"
                title="Admin Console"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setThemeMode((m) => (m === 'bobble' ? 'midnight' : 'bobble'))
              }
              className="bobble-btn p-2 bg-[#0B1224] border border-[#1C2B4F] text-sky-300"
              aria-label="Toggle Bobble theme"
              title="Toggle theme"
            >
              {themeMode === 'bobble' ? (
                <Droplets className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="bobble-btn px-2.5 py-1.5 bg-[#0B1224] border border-[#1C2B4F] text-xs font-semibold text-slate-200 flex items-center gap-1 whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5 text-sky-400" />
              <span>{currentProfile ? 'Account' : 'Sign In'}</span>
            </button>
          </div>
        </header>
      )}

      {/* Main Container */}
      <div
        className={`relative z-10 md:pl-64 flex justify-center ${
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
                : activeTab === 'messages'
                  ? 'flex-1 max-w-4xl mx-auto w-full min-w-0'
                  : 'flex-1 max-w-2xl mx-auto w-full min-w-0'
            }
          >
            {/* ==================== HOME FEED (POSTS + REVIEWS) ==================== */}
            {activeTab === 'home' && (
              <div className="space-y-4">
                <div className="sticky top-[53px] md:top-0 z-20 bg-[#050914]/85 backdrop-blur-md pb-3 pt-1 space-y-2">
                  <div className="grid grid-cols-2 p-1 bobble-surface">
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className={`bobble-btn py-2 text-sm font-semibold flex items-center justify-center gap-2 ${
                        feedMode === 'discover'
                          ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Compass className="w-4 h-4" />
                      <span>Discover</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('following')}
                      className={`bobble-btn py-2 text-sm font-semibold flex items-center justify-center gap-2 ${
                        feedMode === 'following'
                          ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      <span>Following</span>
                    </button>
                  </div>

                  {/* Feed Type Filter */}
                  <div className="flex items-center gap-2">
                    {(
                      [
                        { id: 'all', label: 'All Activity' },
                        { id: 'posts', label: 'Photos & Clips' },
                        { id: 'reviews', label: 'Film Reviews' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFeedTypeFilter(f.id)}
                        className={`bobble-btn px-3 py-1 text-xs font-semibold border whitespace-nowrap ${
                          feedTypeFilter === f.id
                            ? 'bg-blue-600/25 text-sky-200 border-sky-400/45'
                            : 'bg-[#0B1224]/70 text-slate-400 border-[#1C2B4F] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick Create Card (Photo, Video, Review, AI Studio) */}
                <div className="bobble-surface p-3.5 space-y-3">
                  <button
                    type="button"
                    onClick={openCreateHub}
                    className="w-full flex items-center gap-3 text-left group"
                  >
                    <Avatar user={currentProfile} size="sm" />
                    <span className="text-sm text-slate-400 group-hover:text-slate-200 truncate flex-1">
                      {currentProfile
                        ? `Share a photo, video reel, or review, ${currentProfile.displayName.split(' ')[0]}...`
                        : 'Sign in to post photos, reels, AI art, or film reviews...'}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-[#1C2B4F]/70">
                    <button
                      type="button"
                      onClick={openCreateHub}
                      className="bobble-btn px-2.5 py-2 bg-[#050914]/80 hover:bg-blue-600/20 border border-[#1C2B4F] text-xs font-semibold text-sky-300 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Photo</span>
                    </button>
                    <button
                      type="button"
                      onClick={openVideoUploader}
                      className="bobble-btn px-2.5 py-2 bg-[#050914]/80 hover:bg-blue-600/20 border border-[#1C2B4F] text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      <span>Video</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openComposerForFilm(null)}
                      className="bobble-btn px-2.5 py-2 bg-[#050914]/80 hover:bg-blue-600/20 border border-[#1C2B4F] text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <PenLine className="w-3.5 h-3.5 text-sky-400" />
                      <span>Review</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('ai-studio')}
                      className="bobble-btn px-2.5 py-2 bg-[#050914]/80 hover:bg-blue-600/20 border border-[#1C2B4F] text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                      <span>AI Studio</span>
                    </button>
                  </div>
                </div>

                {/* Feed Cards */}
                {isFeedLoading ? (
                  <div className="space-y-4">
                    <ReviewSkeleton />
                    <ReviewSkeleton />
                  </div>
                ) : displayedFeedItems.length === 0 ? (
                  <div className="bobble-surface p-10 text-center space-y-3">
                    <Clapperboard className="w-10 h-10 text-sky-400/50 mx-auto" />
                    <h3 className="font-display text-lg font-semibold text-white">
                      Your Following feed is quiet
                    </h3>
                    <p className="text-sm text-slate-400 max-w-xs mx-auto">
                      Follow creators and cinephiles in Explore or Discover to see their posts and film reviews here.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className="bobble-btn px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm"
                    >
                      Explore Discover
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {displayedFeedItems.map((entry) => {
                      if (entry.kind === 'post') {
                        const post = entry.data;
                        const author = allProfiles[post.authorUid] || {
                          uid: post.authorUid,
                          displayName: 'Creator',
                          username: 'member',
                          bio: '',
                          followersCount: 0,
                          followingCount: 0,
                          verified: false,
                        };
                        const isLiked = post.isEditorial
                          ? Boolean(editorialPostLikes[post.id])
                          : Boolean(firestorePostLikes[post.id]);

                        return (
                          <PostCard
                            key={entry.id}
                            post={post}
                            author={author}
                            currentUid={uid}
                            isFollowing={isFollowingUid(author.uid)}
                            isLiked={isLiked}
                            onToggleFollow={handleToggleFollow}
                            onToggleLike={handleTogglePostLike}
                            onOpenComments={setActiveCommentPostId}
                            onShare={handleSharePost}
                            onOpenProfile={openProfile}
                            onTagClick={openHashtagSearch}
                            onDeletePost={handleDeletePost}
                            onReportPost={
                              !post.isEditorial
                                ? (p) =>
                                    openReportDialog({
                                      targetType: 'post',
                                      targetId: p.id,
                                      targetLabel: p.caption.slice(0, 80),
                                      targetAuthorUid: p.authorUid,
                                    })
                                : undefined
                            }
                          />
                        );
                      }

                      const review = entry.data;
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
                          key={entry.id}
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
                          onReportReview={
                            !review.isEditorial
                              ? (r) =>
                                  openReportDialog({
                                    targetType: 'review',
                                    targetId: r.id,
                                    targetLabel: `${r.filmTitle} review`,
                                    targetAuthorUid: r.authorUid,
                                  })
                              : undefined
                          }
                        />
                      );
                    })}

                    {hasMoreFeedItems && (
                      <div ref={loadMoreRef} className="space-y-4 pt-1">
                        {isLoadingMore ? (
                          <ReviewSkeleton />
                        ) : (
                          <button
                            type="button"
                            onClick={handleLoadMore}
                            className="bobble-btn w-full py-3 bg-[#0B1224] hover:bg-[#111C38] border border-[#1C2B4F] text-sm font-medium text-sky-400"
                          >
                            Load more posts &amp; reviews
                          </button>
                        )}
                      </div>
                    )}

                    {!hasMoreFeedItems && displayedFeedItems.length > 0 && (
                      <div className="text-center py-6 text-xs text-slate-500 flex items-center justify-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-sky-400/80" />
                        <span>End of the feed — you’re all caught up</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== EXPLORE (CREATORS, TRENDING POSTS & FILMS) ==================== */}
            {activeTab === 'explore' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Explore creators, trending posts, films, or #tags..."
                      className="w-full bobble-surface focus:border-sky-400 focus:outline-none pl-12 pr-10 py-3.5 text-sm text-white placeholder-slate-500"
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
                            setSearchFilter('trending');
                          }}
                          className={`bobble-btn shrink-0 px-3 py-1.5 text-xs font-medium border ${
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
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'creators', label: `Creators (${searchResults.creators.length})` },
                        { id: 'trending', label: `Trending (${searchResults.trendingPosts.length})` },
                        { id: 'films', label: `Films (${searchResults.films.length})` },
                        { id: 'reviews', label: `Reviews (${searchResults.reviews.length})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSearchFilter(tab.id)}
                        className={`bobble-btn px-3.5 py-1.5 text-xs font-semibold border whitespace-nowrap ${
                          searchFilter === tab.id
                            ? 'bg-blue-600/25 text-sky-200 border-sky-400/45'
                            : 'bg-[#0B1224] text-slate-400 border-[#1C2B4F] hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Discover Creators */}
                {(searchFilter === 'all' || searchFilter === 'creators') && (
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-sky-400" />
                        Discover Creators
                      </h2>
                    </div>
                    {searchResults.creators.length === 0 ? (
                      <p className="text-sm text-slate-500 bobble-surface p-5 text-center">
                        No creators found matching &quot;{searchQuery}&quot;.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {searchResults.creators.map((u) => {
                          const following = isFollowingUid(u.uid);
                          return (
                            <div
                              key={u.uid}
                              className="bobble-surface hover:border-sky-400/40 p-3.5 flex items-center justify-between gap-2.5 transition-colors"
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
                              <div className="flex items-center gap-1.5 shrink-0">
                                {!u.isEditorial && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartConversation(u.uid)}
                                    className="bobble-btn p-2 bg-[#050914] hover:bg-blue-600/20 border border-[#1C2B4F] text-sky-300"
                                    aria-label={`Message ${u.displayName}`}
                                    title="Send private message"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleToggleFollow(u.uid)}
                                  className={`bobble-btn px-3 py-1.5 text-xs font-semibold border whitespace-nowrap ${
                                    following
                                      ? 'bg-[#111C38] text-slate-300 hover:bg-[#16254A] border-[#1C2B4F]'
                                      : 'bg-blue-600 text-white hover:bg-blue-500 border-sky-400/40'
                                  }`}
                                >
                                  {following ? 'Following' : 'Follow'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Trending Posts */}
                {(searchFilter === 'all' || searchFilter === 'trending') && (
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans px-1 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      Trending Posts
                    </h2>
                    {searchResults.trendingPosts.length === 0 ? (
                      <p className="text-sm text-slate-500 bobble-surface p-5 text-center">
                        No trending posts matching &quot;{searchQuery}&quot;.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {searchResults.trendingPosts.map((post) => {
                          const author =
                            allProfiles[post.authorUid] || CURATED_PROFILES.editorial_clara;
                          const isLiked = post.isEditorial
                            ? Boolean(editorialPostLikes[post.id])
                            : Boolean(firestorePostLikes[post.id]);
                          return (
                            <PostCard
                              key={post.id}
                              post={post}
                              author={author}
                              currentUid={uid}
                              isFollowing={isFollowingUid(author.uid)}
                              isLiked={isLiked}
                              onToggleFollow={handleToggleFollow}
                              onToggleLike={handleTogglePostLike}
                              onOpenComments={setActiveCommentPostId}
                              onShare={handleSharePost}
                              onOpenProfile={openProfile}
                              onTagClick={openHashtagSearch}
                              onDeletePost={handleDeletePost}
                              onReportPost={
                                !post.isEditorial
                                  ? (p) =>
                                      openReportDialog({
                                        targetType: 'post',
                                        targetId: p.id,
                                        targetLabel: p.caption.slice(0, 80),
                                        targetAuthorUid: p.authorUid,
                                      })
                                  : undefined
                              }
                            />
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

                {/* Matching Films Grid */}
                {(searchFilter === 'all' || searchFilter === 'films') && (
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans px-1">
                      Film Catalog
                    </h2>
                    {searchResults.films.length === 0 ? (
                      <p className="text-sm text-slate-500 bobble-surface p-5 text-center">
                        No films matching &quot;{searchQuery}&quot;.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                        {searchResults.films.map((film) => {
                          const stat = filmStatsMap[film.id];
                          const inWatchlist = Boolean(watchlist[film.id]);
                          return (
                            <div
                              key={film.id}
                              className="bobble-surface hover:border-sky-400/40 overflow-hidden flex flex-col group transition-colors"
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

                {/* Matching Reviews */}
                {(searchFilter === 'all' || searchFilter === 'reviews') && (
                  <section className="space-y-3">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 font-sans px-1">
                      Trending Reviews
                    </h2>
                    {searchResults.reviews.length === 0 ? (
                      <p className="text-sm text-slate-500 bobble-surface p-5 text-center">
                        No reviews found matching &quot;{searchQuery}&quot;.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {searchResults.reviews.map((review) => {
                          const author =
                            allProfiles[review.authorUid] || CURATED_PROFILES.editorial_clara;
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
                              onReportReview={
                                !review.isEditorial
                                  ? (r) =>
                                      openReportDialog({
                                        targetType: 'review',
                                        targetId: r.id,
                                        targetLabel: `${r.filmTitle} review`,
                                        targetAuthorUid: r.authorUid,
                                      })
                                  : undefined
                              }
                            />
                          );
                        })}
                      </div>
                    )}
                  </section>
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

            {/* ==================== AI STUDIO ==================== */}
            {activeTab === 'ai-studio' && (
              <AiStudioView
                onShareImageToFeed={handleShareAiImageToFeed}
                onShareVideoToReels={handleShareAiVideoToReels}
              />
            )}

            {/* ==================== MESSAGES ==================== */}
            {activeTab === 'messages' && (
              <MessagesView
                currentUid={uid}
                profiles={allProfiles}
                conversations={conversations}
                activeConversationId={activeConversationId}
                messages={directMessages}
                onSelectConversation={setActiveConversationId}
                onStartConversation={handleStartConversation}
                onSendMessage={handleSendDirectMessage}
                onDeleteMessage={handleDeleteDirectMessage}
                onOpenProfile={openProfile}
                onRequestAuth={() => setIsAuthModalOpen(true)}
              />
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
                      Likes, comments, follows, and direct messages
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="bobble-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-sky-300 text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                {!currentProfile ? (
                  <div className="bobble-surface p-8 text-center space-y-3">
                    <Bell className="w-9 h-9 text-sky-400/50 mx-auto" />
                    <p className="text-sm text-slate-300">
                      Sign in with Google to receive live alerts for likes, comments, follows, and messages.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="bobble-btn px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
                    >
                      Sign In
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="bobble-surface p-10 text-center space-y-2">
                    <Bell className="w-9 h-9 text-sky-400/50 mx-auto" />
                    <p className="text-sm font-medium text-slate-300">
                      No notifications yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Publish a post, review, or video reel to start connecting.
                    </p>
                  </div>
                ) : (
                  <div className="bobble-surface divide-y divide-[#1C2B4F]/80 overflow-hidden">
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
                      const postRef = n.postId
                        ? allPosts.find((p) => p.id === n.postId)
                        : null;
                      const videoRef = n.videoId
                        ? allVideos.find((v) => v.id === n.videoId)
                        : null;

                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            void markNotificationRead(n);
                            if (n.type === 'follow') {
                              openProfile(actor.uid);
                            } else if (n.type === 'message') {
                              void handleStartConversation(actor.uid);
                            } else if (postRef) {
                              setActiveCommentPostId(postRef.id);
                            } else if (videoRef) {
                              setActiveCommentVideoId(videoRef.id);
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

            {/* ==================== PROFILE (FOLLOWERS, FOLLOWING & POSTS) ==================== */}
            {activeTab === 'profile' && (
              <div className="space-y-5">
                <div className="bobble-surface overflow-hidden">
                  <div className="h-24 bg-gradient-to-r from-blue-900/80 via-[#111C38] to-sky-900/50 border-b border-[#1C2B4F]" />
                  <div className="px-5 pb-5">
                    <div className="flex items-end justify-between -mt-10 mb-3.5 gap-3">
                      <Avatar
                        user={viewedUser}
                        size="lg"
                        className="ring-4 ring-[#0B1224]"
                      />
                      <div className="flex items-center gap-2 pb-1 flex-wrap justify-end">
                        {isViewingOwnProfile ? (
                          <button
                            type="button"
                            onClick={() => setIsEditProfileOpen(true)}
                            className="bobble-btn px-4 py-2 bg-[#050914] hover:bg-[#111C38] border border-[#1C2B4F] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-sky-400" />
                            Edit Profile
                          </button>
                        ) : (
                          <>
                            {!viewedUser.isEditorial && (
                              <button
                                type="button"
                                onClick={() => handleStartConversation(viewedUser.uid)}
                                className="bobble-btn px-3.5 py-2 bg-[#050914] hover:bg-[#111C38] border border-[#1C2B4F] text-xs sm:text-sm font-semibold text-sky-300 inline-flex items-center gap-1.5"
                              >
                                <MessageSquare className="w-4 h-4" />
                                Message
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleToggleFollow(viewedUser.uid)}
                              className={`bobble-btn px-4 py-2 text-sm font-semibold inline-flex items-center gap-1.5 border ${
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
                            {!viewedUser.isEditorial && (
                              <button
                                type="button"
                                onClick={() =>
                                  openReportDialog({
                                    targetType: 'user',
                                    targetId: viewedUser.uid,
                                    targetLabel: `@${viewedUser.username}`,
                                    targetAuthorUid: viewedUser.uid,
                                  })
                                }
                                className="bobble-btn p-2 bg-[#050914] hover:bg-[#111C38] border border-[#1C2B4F] text-slate-400 hover:text-amber-300"
                                aria-label="Report user"
                                title="Report user"
                              >
                                <Flag className="w-4 h-4" />
                              </button>
                            )}
                          </>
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
                        {viewedUser.suspended && (
                          <span className="text-xs font-semibold text-red-400">
                            · Suspended
                          </span>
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
                      <button
                        type="button"
                        onClick={() => setProfileSection('posts')}
                        className="bg-[#050914]/75 hover:bg-[#111C38] rounded-xl py-2.5 border border-[#1C2B4F]/50 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {profilePosts.length + profileReviews.length}
                        </p>
                        <p className="text-[11px] text-slate-400">Posts</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileSection('reels')}
                        className="bg-[#050914]/75 hover:bg-[#111C38] rounded-xl py-2.5 border border-[#1C2B4F]/50 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {profileVideos.length}
                        </p>
                        <p className="text-[11px] text-slate-400">Reels</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openFollowersModal('followers', viewedUser)}
                        className="bg-[#050914]/75 hover:bg-[#111C38] rounded-xl py-2.5 border border-[#1C2B4F]/50 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {viewedUser.followersCount.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-slate-400">Followers</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openFollowersModal('following', viewedUser)}
                        className="bg-[#050914]/75 hover:bg-[#111C38] rounded-xl py-2.5 border border-[#1C2B4F]/50 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-white tabular-nums">
                          {viewedUser.followingCount}
                        </p>
                        <p className="text-[11px] text-slate-400">Following</p>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Section Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 bobble-surface p-1">
                    <button
                      type="button"
                      onClick={() => setProfileSection('posts')}
                      className={`bobble-btn px-3 py-1.5 text-xs font-semibold ${
                        profileSection === 'posts'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Posts ({profilePosts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSection('reviews')}
                      className={`bobble-btn px-3 py-1.5 text-xs font-semibold ${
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
                      className={`bobble-btn px-3 py-1.5 text-xs font-semibold ${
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
                          className={`bobble-btn px-3 py-1.5 text-xs font-semibold ${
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
                          className={`bobble-btn px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${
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

                  {(profileSection === 'reviews' || profileSection === 'bookmarks') && (
                    <div className="flex items-center gap-1 bobble-surface p-1">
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
                {profileSection === 'posts' ? (
                  profilePosts.length === 0 ? (
                    <div className="bobble-surface p-10 text-center space-y-3">
                      <ImageIcon className="w-8 h-8 text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-300">
                        No photo or studio posts yet
                      </p>
                      {isViewingOwnProfile && (
                        <button
                          type="button"
                          onClick={openCreateHub}
                          className="bobble-btn px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
                        >
                          Create Photo Post
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {profilePosts.map((post) => {
                        const author = allProfiles[post.authorUid] || viewedUser;
                        const isLiked = post.isEditorial
                          ? Boolean(editorialPostLikes[post.id])
                          : Boolean(firestorePostLikes[post.id]);
                        return (
                          <PostCard
                            key={post.id}
                            post={post}
                            author={author}
                            currentUid={uid}
                            isFollowing={isFollowingUid(author.uid)}
                            isLiked={isLiked}
                            onToggleFollow={handleToggleFollow}
                            onToggleLike={handleTogglePostLike}
                            onOpenComments={setActiveCommentPostId}
                            onShare={handleSharePost}
                            onOpenProfile={openProfile}
                            onTagClick={openHashtagSearch}
                            onDeletePost={handleDeletePost}
                            onReportPost={
                              !post.isEditorial
                                ? (p) =>
                                    openReportDialog({
                                      targetType: 'post',
                                      targetId: p.id,
                                      targetLabel: p.caption.slice(0, 80),
                                      targetAuthorUid: p.authorUid,
                                    })
                                : undefined
                            }
                          />
                        );
                      })}
                    </div>
                  )
                ) : profileSection === 'reels' ? (
                  profileVideos.length === 0 ? (
                    <div className="bobble-surface p-10 text-center space-y-3">
                      <VideoIcon className="w-8 h-8 text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-300">
                        No video reels uploaded yet
                      </p>
                      {isViewingOwnProfile && (
                        <button
                          type="button"
                          onClick={openVideoUploader}
                          className="bobble-btn px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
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
                          className="group bobble-surface hover:border-sky-400/50 overflow-hidden text-left transition-colors"
                        >
                          <div className="relative aspect-video bg-[#050914] overflow-hidden">
                            {vid.posterUrl ? (
                              <img
                                src={vid.posterUrl}
                                alt={vid.title}
                                referrerPolicy="no-referrer"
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
                    <div className="bobble-surface p-10 text-center space-y-2">
                      <FilmIcon className="w-8 h-8 text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-300">
                        Your watchlist is empty
                      </p>
                      <p className="text-xs text-slate-500">
                        Browse Explore to queue movies you want to watch next.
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
                            className="bobble-surface overflow-hidden flex flex-col"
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
                  <div className="bobble-surface p-10 text-center space-y-2">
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
                        className="group relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#0B1224] border border-[#1C2B4F] text-left focus:outline-none focus:ring-2 focus:ring-sky-400"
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
                          onReportReview={
                            !review.isEditorial
                              ? (r) =>
                                  openReportDialog({
                                    targetType: 'review',
                                    targetId: r.id,
                                    targetLabel: `${r.filmTitle} review`,
                                    targetAuthorUid: r.authorUid,
                                  })
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== ADMIN CONSOLE ==================== */}
            {activeTab === 'admin' && (
              <AdminDashboardView
                isAdmin={isAdmin}
                currentUid={uid}
                profiles={Object.values(allProfiles)}
                posts={allPosts}
                reviews={allReviews}
                videos={allVideos}
                reports={reports}
                onToggleVerifyUser={handleToggleVerifyUser}
                onToggleSuspendUser={handleToggleSuspendUser}
                onDeletePost={handleDeletePost}
                onDeleteReview={handleDeleteReview}
                onDeleteVideo={handleDeleteVideo}
                onUpdateReportStatus={handleUpdateReportStatus}
                onDeleteReportedTarget={handleDeleteReportedTarget}
                onRequestAuth={() => setIsAuthModalOpen(true)}
              />
            )}
          </main>

          {/* Desktop Right Rail */}
          {activeTab !== 'reels' && activeTab !== 'messages' && (
            <aside className="hidden xl:block w-80 shrink-0 space-y-5">
              <div className="sticky top-6 space-y-5">
                {/* AI Studio & Reels Spotlight */}
                <div className="bobble-surface p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-400" />
                      <h3 className="font-display text-base font-semibold text-white">
                        AI Studio &amp; Reels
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
                    Generate visuals and short clips in AI Studio, or swipe vertically through community Video Reels.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ai-studio')}
                      className="bobble-btn flex-1 py-2 px-3 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-xs font-semibold"
                    >
                      Open AI Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reels')}
                      className="bobble-btn py-2 px-3 bg-[#050914] hover:bg-[#111C38] border border-[#1C2B4F] text-sky-300 text-xs font-semibold"
                    >
                      Reels
                    </button>
                  </div>
                </div>

                {/* Featured Screenings */}
                <div className="bobble-surface p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-white">
                      Curated Program
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchFilter('films');
                        setSearchQuery('');
                        setActiveTab('explore');
                      }}
                      className="text-xs text-sky-400 hover:text-sky-300 font-medium"
                    >
                      Explore all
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

                {/* Trending Topics */}
                <div className="bobble-surface p-4 space-y-3">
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
                        className="bobble-btn px-2.5 py-1 bg-[#050914] hover:bg-blue-600/20 border border-[#1C2B4F] hover:border-sky-400/40 text-xs text-slate-300 hover:text-sky-300"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Creators to Follow */}
                <div className="bobble-surface p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Creators to Follow</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchFilter('creators');
                        setSearchQuery('');
                        setActiveTab('explore');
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
                            className={`bobble-btn shrink-0 px-3 py-1 text-[11px] font-semibold border ${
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

      {/* Floating Scroll-Up Button on Feed / Explore / Profile */}
      {showScrollUp && activeTab !== 'reels' && activeTab !== 'messages' && (
        <button
          type="button"
          onClick={scrollToPageTop}
          className="bobble-btn fixed bottom-20 md:bottom-8 right-5 z-30 px-3.5 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-xs font-semibold shadow-xl shadow-blue-950/60 border border-sky-300/30 flex items-center gap-1.5"
          aria-label="Scroll back to top"
        >
          <ArrowUp className="w-4 h-4" />
          <span>Scroll Up</span>
        </button>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bobble-sidebar border-t border-[#1C2B4F] px-2 py-1.5"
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
            <span className="text-[10px] mt-0.5 font-medium whitespace-nowrap">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'explore' ? 'text-sky-400' : 'text-slate-400'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium whitespace-nowrap">Explore</span>
          </button>

          <button
            type="button"
            onClick={openCreateHub}
            className="flex flex-col items-center py-1 rounded-xl text-white"
            aria-label="Create post or upload"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-sky-400 flex items-center justify-center shadow-lg shadow-blue-900/50">
              <Plus className="w-5 h-5" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reels')}
            className={`flex flex-col items-center py-1.5 rounded-xl transition-colors ${
              activeTab === 'reels' ? 'text-sky-400' : 'text-slate-400'
            }`}
          >
            <VideoIcon className="w-5 h-5" />
            <span className="text-[10px] mt-0.5 font-medium whitespace-nowrap">Reels</span>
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
            <span className="text-[10px] mt-0.5 font-medium whitespace-nowrap">Profile</span>
          </button>
        </div>
      </nav>

      {/* Modals & Drawers */}
      {isCreateHubOpen && (
        <CreateHubModal
          films={allFilms}
          onClose={() => setIsCreateHubOpen(false)}
          onPublishPhotoPost={handlePublishPhotoPost}
          onOpenVideoUploader={openVideoUploader}
          onOpenReviewComposer={() => openComposerForFilm(null)}
          onOpenAiStudio={() => setActiveTab('ai-studio')}
        />
      )}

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

      {activeCommentPost && (
        <PostDiscussionDrawer
          post={activeCommentPost}
          comments={activePostComments}
          profiles={allProfiles}
          currentUid={uid}
          currentProfile={currentProfile}
          onClose={() => setActiveCommentPostId(null)}
          onAddComment={handleAddPostComment}
          onDeleteComment={handleDeletePostComment}
          onOpenProfile={openProfile}
          onRequestAuth={() => setIsAuthModalOpen(true)}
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

      {followersModal && (
        <FollowersModal
          mode={followersModal.mode}
          targetUser={followersModal.user}
          users={followersModalUsers}
          currentUid={uid}
          isFollowingUid={isFollowingUid}
          onToggleFollow={handleToggleFollow}
          onOpenProfile={openProfile}
          onMessageUser={handleStartConversation}
          onClose={() => setFollowersModal(null)}
        />
      )}

      {reportTarget && (
        <ReportModal
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitReport={handleSubmitReport}
        />
      )}

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#0B1224] border border-sky-400/40 text-white text-xs sm:text-sm font-medium shadow-2xl shadow-blue-950/60 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
