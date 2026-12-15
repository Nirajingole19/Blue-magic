import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  Bell,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Compass,
  Edit3,
  Film as FilmIcon,
  Flag,
  Flame,
  Grid,
  Hash,
  Home,
  Image as ImageIcon,
  LayoutGrid,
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
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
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
  arrayRemove,
  arrayUnion,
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
  setDoc,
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
  DirectMessageType,
  Film,
  FilmReview,
  MessageReaction,
  ModerationReport,
  PostComment,
  ReplyReference,
  ReviewComment,
  SharedContentRef,
  SocialPost,
  ThemeMode,
  UserPresence,
  VideoComment,
  WatchlistEntry,
} from './types/cinema';
import {
  dataUrlToBlob,
  removeLocalVideoBlob,
  saveLocalVideoBlob,
} from './utils/videoStorage';
import { notifyDesktopNewMessage } from './utils/chatMedia';
import {
  Avatar,
  copyToClipboard,
  extractHashtags,
  FilmPosterImage,
  ReviewSkeleton,
} from './components/CinemaPrimitives';
import { ReviewCard } from './components/ReviewCard';
import { PostCard } from './components/PostCard';
import { FilmDetailModal } from './components/FilmDetailModal';
import { VideoReelFeed } from './components/VideoReelFeed';
import { AiStudioView } from './components/AiStudioView';
import { MessagesView } from './components/MessagesView';
import { ShareTargetModal } from './components/GifAndEmojiPickers';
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
  // Theme state (Midnight Neon Dark default, toggleable to Light)
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('magic_blue_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', themeMode === 'dark');
    root.setAttribute('data-theme', themeMode);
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

  // Messages, Presence, Blocking & Admin state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [conversationReactions, setConversationReactions] = useState<MessageReaction[]>([]);
  const [presenceMap, setPresenceMap] = useState<Record<string, UserPresence>>({});
  const [blockedUids, setBlockedUids] = useState<Record<string, boolean>>({});
  const [conversationBlockedByPeer, setConversationBlockedByPeer] = useState(false);
  const [reports, setReports] = useState<ModerationReport[]>([]);

  // Navigation & View state
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [feedMode, setFeedMode] = useState<'following' | 'discover'>('discover');
  const [feedTypeFilter, setFeedTypeFilter] = useState<
    'all' | 'posts' | 'reviews' | 'trending'
  >('all');
  const [heroSlide, setHeroSlide] = useState<0 | 1 | 2>(0);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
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
  const [shareTargetModalState, setShareTargetModalState] = useState<{
    title: string;
    subtitle?: string;
    sharedRef: SharedContentRef;
    shareUrl: string;
    onSharedCount?: () => void;
  } | null>(null);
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

  // Live listener refs to avoid stale closures or listener churn
  const activeTabRef = useRef<AppTab>(activeTab);
  activeTabRef.current = activeTab;
  const activeConversationIdRef = useRef<string | null>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const conversationsRef = useRef<Conversation[]>(conversations);
  conversationsRef.current = conversations;
  const blockedUidsRef = useRef<Record<string, boolean>>(blockedUids);
  blockedUidsRef.current = blockedUids;
  const profilesRef = useRef<Record<string, CinephileProfile>>({});
  const markingReadRef = useRef<Set<string>>(new Set());
  const markingDeliveredRef = useRef<Set<string>>(new Set());
  const notifInitializedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());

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
      setConversationReactions([]);
      setBlockedUids({});
      setPresenceMap({});
      setConversationBlockedByPeer(false);
      notifInitializedRef.current = false;
      seenNotifIdsRef.current.clear();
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

    const blockedQ = query(
      collection(db, 'users', uid, 'blocked'),
      where('uid', '==', uid),
      limit(50)
    );
    const unsubBlocked = onSnapshot(
      blockedQ,
      (snap) => {
        const next: Record<string, boolean> = {};
        snap.docs.forEach((d) => {
          next[d.data().targetUid || d.id] = true;
        });
        setBlockedUids(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/blocked`)
    );

    const presenceQ = query(collection(db, 'presence'), limit(50));
    const unsubPresence = onSnapshot(
      presenceQ,
      (snap) => {
        const next: Record<string, UserPresence> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          next[d.id] = {
            uid: data.uid || d.id,
            online: Boolean(data.online),
            lastSeenMs: tsToMs(data.lastSeen),
            updatedAtMs: tsToMs(data.updatedAt),
          };
        });
        setPresenceMap(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'presence')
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
              conversationId: data.conversationId,
              message: data.message,
              read: Boolean(data.read),
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);

        if (notifInitializedRef.current) {
          next.forEach((n) => {
            if (seenNotifIdsRef.current.has(n.id)) return;
            seenNotifIdsRef.current.add(n.id);
            if (n.read || n.type !== 'message') return;
            if (blockedUidsRef.current[n.actorUid]) return;

            const conv = n.conversationId
              ? conversationsRef.current.find((c) => c.id === n.conversationId)
              : undefined;
            if (conv?.mutedBy.includes(uid)) return;

            const viewingThisChat =
              activeTabRef.current === 'messages' &&
              Boolean(n.conversationId) &&
              activeConversationIdRef.current === n.conversationId;
            if (viewingThisChat && !document.hidden) return;

            const actor = profilesRef.current[n.actorUid];
            const senderName = actor?.displayName || 'New message';
            showToast(`${senderName}: ${n.message}`);
            notifyDesktopNewMessage({
              title: senderName,
              body: n.message,
              tag: n.id,
              icon: actor?.avatarUrl,
              onClick: () => {
                if (n.conversationId) {
                  setActiveConversationId(n.conversationId);
                  setActiveTab('messages');
                }
              },
            });
          });
        } else {
          next.forEach((n) => seenNotifIdsRef.current.add(n.id));
          notifInitializedRef.current = true;
        }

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
              lastMessageId: data.lastMessageId || undefined,
              lastMessageType: data.lastMessageType || 'text',
              lastSenderUid: data.lastSenderUid || '',
              unreadP0: typeof data.unreadP0 === 'number' ? data.unreadP0 : 0,
              unreadP1: typeof data.unreadP1 === 'number' ? data.unreadP1 : 0,
              mutedBy: Array.isArray(data.mutedBy) ? data.mutedBy : [],
              hiddenBy: Array.isArray(data.hiddenBy) ? data.hiddenBy : [],
              clearedAtMsP0: typeof data.clearedAtMsP0 === 'number' ? data.clearedAtMsP0 : 0,
              clearedAtMsP1: typeof data.clearedAtMsP1 === 'number' ? data.clearedAtMsP1 : 0,
              typingP0UntilMs: typeof data.typingP0UntilMs === 'number' ? data.typingP0UntilMs : 0,
              typingP1UntilMs: typeof data.typingP1UntilMs === 'number' ? data.typingP1UntilMs : 0,
              lastReadAtMsP0: typeof data.lastReadAtMsP0 === 'number' ? data.lastReadAtMsP0 : 0,
              lastReadAtMsP1: typeof data.lastReadAtMsP1 === 'number' ? data.lastReadAtMsP1 : 0,
              deliveredAtMsP0: typeof data.deliveredAtMsP0 === 'number' ? data.deliveredAtMsP0 : 0,
              deliveredAtMsP1: typeof data.deliveredAtMsP1 === 'number' ? data.deliveredAtMsP1 : 0,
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
      unsubBlocked();
      unsubPresence();
      unsubNotif();
      unsubConvs();
    };
  }, [authReady, uid, showToast]);

  // Online Presence Lifecycle (Login, Visibility, Page Hide)
  useEffect(() => {
    if (!authReady || !uid || needsOnboarding) return;
    const presenceRef = doc(db, 'presence', uid);
    let active = true;

    const writePresence = (online: boolean) => {
      if (!active) return;
      setDoc(presenceRef, {
        uid,
        online,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        if (!isTransientOfflineError(err)) {
          // Non-fatal if onboarding or sign-out occurs mid-flight
        }
      });
    };

    writePresence(!document.hidden);

    const onVisibility = () => {
      writePresence(!document.hidden);
    };
    const onPageHide = () => {
      writePresence(false);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
    };
  }, [authReady, uid, needsOnboarding]);

  // Active Conversation Messages, Reactions & Peer Block Listeners + Read/Delivered Receipts
  useEffect(() => {
    markingReadRef.current.clear();
    markingDeliveredRef.current.clear();

    if (!authReady || !uid || !activeConversationId) {
      setDirectMessages([]);
      setConversationReactions([]);
      setConversationBlockedByPeer(false);
      return;
    }

    const msgQ = query(
      collection(db, 'conversations', activeConversationId, 'messages'),
      where('conversationId', '==', activeConversationId),
      limit(100)
    );
    const unsubMsgs = onSnapshot(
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
              type: (data.type || 'text') as DirectMessageType,
              text: data.text || '',
              mediaUrl: data.mediaUrl || undefined,
              mediaName: data.mediaName || undefined,
              mediaMime: data.mediaMime || undefined,
              mediaSize: typeof data.mediaSize === 'number' ? data.mediaSize : undefined,
              mediaDurationSec:
                typeof data.mediaDurationSec === 'number' ? data.mediaDurationSec : undefined,
              replyTo: data.replyTo || undefined,
              sharedRef: data.sharedRef || undefined,
              forwardedFromUid: data.forwardedFromUid || undefined,
              status: (data.status || 'sent') as 'sent' | 'delivered' | 'read',
              deliveredAtMs: data.deliveredAt ? tsToMs(data.deliveredAt) : undefined,
              readAtMs: data.readAt ? tsToMs(data.readAt) : undefined,
              editedAtMs: data.editedAt ? tsToMs(data.editedAt) : undefined,
              deletedForAll: Boolean(data.deletedForAll),
              createdAtLabel: formatRelativeTime(ms),
              createdAtMs: ms,
              updatedAtMs: data.updatedAt ? tsToMs(data.updatedAt) : undefined,
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setDirectMessages(next);

        const viewingThread =
          activeTabRef.current === 'messages' &&
          activeConversationIdRef.current === activeConversationId;

        const conv = conversationsRef.current.find((c) => c.id === activeConversationId);
        const myIndex = conv ? (conv.participants[0] === uid ? 0 : 1) : -1;

        if (viewingThread) {
          const toRead = next.filter(
            (m) =>
              m.senderUid !== uid &&
              m.status !== 'read' &&
              !markingReadRef.current.has(m.id)
          );
          if (
            toRead.length > 0 ||
            (conv && myIndex !== -1 && (myIndex === 0 ? conv.unreadP0 : conv.unreadP1) > 0)
          ) {
            const batch = writeBatch(db);
            let hasOps = false;
            toRead.slice(0, 40).forEach((m) => {
              markingReadRef.current.add(m.id);
              const msgRef = doc(db, 'conversations', activeConversationId, 'messages', m.id);
              batch.update(msgRef, {
                status: 'read',
                deliveredAt: m.deliveredAtMs
                  ? Timestamp.fromMillis(m.deliveredAtMs)
                  : serverTimestamp(),
                readAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              hasOps = true;
            });
            if (conv && myIndex !== -1) {
              const nowMs = Math.floor(Date.now());
              batch.update(doc(db, 'conversations', activeConversationId), {
                [myIndex === 0 ? 'unreadP0' : 'unreadP1']: 0,
                [myIndex === 0 ? 'lastReadAtMsP0' : 'lastReadAtMsP1']: nowMs,
                [myIndex === 0 ? 'deliveredAtMsP0' : 'deliveredAtMsP1']: nowMs,
              });
              hasOps = true;
            }
            if (hasOps) {
              batch.commit().catch(() => {
                // ignore transient offline batch error
              });
            }
          }
        } else {
          const toDeliver = next.filter(
            (m) =>
              m.senderUid !== uid &&
              m.status === 'sent' &&
              !markingDeliveredRef.current.has(m.id)
          );
          if (toDeliver.length > 0) {
            const batch = writeBatch(db);
            toDeliver.slice(0, 40).forEach((m) => {
              markingDeliveredRef.current.add(m.id);
              batch.update(doc(db, 'conversations', activeConversationId, 'messages', m.id), {
                status: 'delivered',
                deliveredAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            });
            if (conv && myIndex !== -1) {
              batch.update(doc(db, 'conversations', activeConversationId), {
                [myIndex === 0 ? 'deliveredAtMsP0' : 'deliveredAtMsP1']: Math.floor(Date.now()),
              });
            }
            batch.commit().catch(() => {
              // ignore transient offline batch error
            });
          }
        }
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `conversations/${activeConversationId}/messages`
        )
    );

    const reactQ = query(
      collection(db, 'conversations', activeConversationId, 'reactions'),
      where('conversationId', '==', activeConversationId),
      limit(200)
    );
    const unsubReactions = onSnapshot(
      reactQ,
      (snap) => {
        const next: MessageReaction[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: data.id || d.id,
            conversationId: data.conversationId,
            messageId: data.messageId,
            uid: data.uid,
            emoji: data.emoji,
            createdAtMs: tsToMs(data.createdAt),
          };
        });
        setConversationReactions(next);
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `conversations/${activeConversationId}/reactions`
        )
    );

    const parts = activeConversationId.split('__');
    const peerUid = parts.find((p) => p !== uid);
    let unsubPeerBlock = () => {};
    if (peerUid) {
      unsubPeerBlock = onSnapshot(
        doc(db, 'conversations', activeConversationId, 'blocks', peerUid),
        (snap) => {
          setConversationBlockedByPeer(snap.exists());
        },
        () => {
          setConversationBlockedByPeer(false);
        }
      );
    } else {
      setConversationBlockedByPeer(false);
    }

    return () => {
      unsubMsgs();
      unsubReactions();
      unsubPeerBlock();
    };
  }, [authReady, uid, activeConversationId, showToast]);

  // Also clear unread count immediately when switching onto Messages tab with an active conversation
  useEffect(() => {
    if (activeTab !== 'messages' || !uid || !activeConversationId) return;
    const conv = conversations.find((c) => c.id === activeConversationId);
    if (!conv) return;
    const myIndex = conv.participants[0] === uid ? 0 : 1;
    const myUnread = myIndex === 0 ? conv.unreadP0 : conv.unreadP1;
    const unreadMsgs = directMessages.filter(
      (m) => m.senderUid !== uid && m.status !== 'read' && !markingReadRef.current.has(m.id)
    );
    if (myUnread === 0 && unreadMsgs.length === 0) return;

    const batch = writeBatch(db);
    unreadMsgs.slice(0, 40).forEach((m) => {
      markingReadRef.current.add(m.id);
      batch.update(doc(db, 'conversations', activeConversationId, 'messages', m.id), {
        status: 'read',
        deliveredAt: m.deliveredAtMs ? Timestamp.fromMillis(m.deliveredAtMs) : serverTimestamp(),
        readAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    const nowMs = Math.floor(Date.now());
    batch.update(doc(db, 'conversations', activeConversationId), {
      [myIndex === 0 ? 'unreadP0' : 'unreadP1']: 0,
      [myIndex === 0 ? 'lastReadAtMsP0' : 'lastReadAtMsP1']: nowMs,
      [myIndex === 0 ? 'deliveredAtMsP0' : 'deliveredAtMsP1']: nowMs,
    });
    batch.commit().catch(() => {
      // non-fatal if offline
    });
  }, [activeTab, uid, activeConversationId, conversations, directMessages]);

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
    const merged = { ...CURATED_PROFILES, ...firestoreProfiles };
    profilesRef.current = merged;
    return merged;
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
    const stats: Record<string, { count: number }> = {};
    allReviews.forEach((r) => {
      if (!stats[r.filmId]) stats[r.filmId] = { count: 0 };
      stats[r.filmId].count += 1;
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
    if (uid) {
      try {
        await setDoc(doc(db, 'presence', uid), {
          uid,
          online: false,
          lastSeen: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // non-fatal
      }
    }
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

  const handleSharePost = (post: SocialPost) => {
    const shareUrl = `${window.location.origin}/?post=${post.id}`;
    const author = allProfiles[post.authorUid];
    const bumpShareCount = async () => {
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
          // non-fatal
        }
      }
    };

    setShareTargetModalState({
      title: 'Share Post',
      subtitle: post.filmTitle || 'Magic Blue Feed',
      shareUrl,
      sharedRef: {
        kind: 'post',
        itemId: post.id,
        title: (post.filmTitle || `${author?.displayName || 'Creator'}'s Post`).slice(0, 160),
        subtitle: post.caption.slice(0, 220),
        authorName: (author?.displayName || 'Creator').slice(0, 80),
        mediaUrl: (post.mediaUrl || post.posterUrl || '').slice(0, 580),
      },
      onSharedCount: () => {
        void bumpShareCount();
      },
    });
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

  // --- Private Conversations & Rich Direct Messages ---
  const ensureConversationExists = async (targetUid: string): Promise<string | null> => {
    if (!requireSignedInProfile() || !uid) return null;
    if (targetUid === uid || CURATED_PROFILES[targetUid]) return null;

    const convId = [uid, targetUid].sort().join('__');
    const convRef = doc(db, 'conversations', convId);
    const existing = conversations.find((c) => c.id === convId);
    if (existing) {
      if (existing.hiddenBy.includes(uid)) {
        try {
          await updateDoc(convRef, { hiddenBy: arrayRemove(uid) });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
        }
      }
      return convId;
    }

    try {
      const snap = await getDoc(convRef);
      if (!snap.exists()) {
        await setDoc(convRef, {
          id: convId,
          participants: [uid, targetUid].sort(),
          lastMessage: '',
          lastSenderUid: uid,
          unreadP0: 0,
          unreadP1: 0,
          mutedBy: [],
          hiddenBy: [],
          clearedAtMsP0: 0,
          clearedAtMsP1: 0,
          typingP0UntilMs: 0,
          typingP1UntilMs: 0,
          lastReadAtMsP0: 0,
          lastReadAtMsP1: 0,
          deliveredAtMsP0: 0,
          deliveredAtMsP1: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        if (Array.isArray(data.hiddenBy) && data.hiddenBy.includes(uid)) {
          await updateDoc(convRef, { hiddenBy: arrayRemove(uid) });
        }
      }
      return convId;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
      return null;
    }
  };

  const handleStartConversation = async (targetUid: string) => {
    const convId = await ensureConversationExists(targetUid);
    if (!convId) return;
    setActiveConversationId(convId);
    setActiveTab('messages');
  };

  const handleSendRichMessage = async (payload: {
    conversationId: string;
    type: DirectMessageType;
    text: string;
    mediaUrl?: string;
    mediaName?: string;
    mediaMime?: string;
    mediaSize?: number;
    mediaDurationSec?: number;
    replyTo?: ReplyReference;
    sharedRef?: SharedContentRef;
    forwardedFromUid?: string;
  }) => {
    if (!requireSignedInProfile() || !uid) return;
    const convRef = doc(db, 'conversations', payload.conversationId);
    let conv = conversations.find((c) => c.id === payload.conversationId);

    if (!conv) {
      try {
        const snap = await getDoc(convRef);
        if (snap.exists()) {
          const data = snap.data();
          conv = {
            id: data.id || snap.id,
            participants: Array.isArray(data.participants) ? data.participants : [],
            lastMessage: data.lastMessage || '',
            lastMessageId: data.lastMessageId || undefined,
            lastMessageType: data.lastMessageType || 'text',
            lastSenderUid: data.lastSenderUid || '',
            unreadP0: typeof data.unreadP0 === 'number' ? data.unreadP0 : 0,
            unreadP1: typeof data.unreadP1 === 'number' ? data.unreadP1 : 0,
            mutedBy: Array.isArray(data.mutedBy) ? data.mutedBy : [],
            hiddenBy: Array.isArray(data.hiddenBy) ? data.hiddenBy : [],
            clearedAtMsP0: typeof data.clearedAtMsP0 === 'number' ? data.clearedAtMsP0 : 0,
            clearedAtMsP1: typeof data.clearedAtMsP1 === 'number' ? data.clearedAtMsP1 : 0,
            typingP0UntilMs: typeof data.typingP0UntilMs === 'number' ? data.typingP0UntilMs : 0,
            typingP1UntilMs: typeof data.typingP1UntilMs === 'number' ? data.typingP1UntilMs : 0,
            lastReadAtMsP0: typeof data.lastReadAtMsP0 === 'number' ? data.lastReadAtMsP0 : 0,
            lastReadAtMsP1: typeof data.lastReadAtMsP1 === 'number' ? data.lastReadAtMsP1 : 0,
            deliveredAtMsP0: typeof data.deliveredAtMsP0 === 'number' ? data.deliveredAtMsP0 : 0,
            deliveredAtMsP1: typeof data.deliveredAtMsP1 === 'number' ? data.deliveredAtMsP1 : 0,
            createdAtMs: tsToMs(data.createdAt),
            updatedAtMs: tsToMs(data.updatedAt),
            updatedAtLabel: 'Just now',
          };
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `conversations/${payload.conversationId}`);
        return;
      }
    }

    if (!conv || conv.participants.length !== 2) return;
    const myIndex = conv.participants[0] === uid ? 0 : 1;
    const peerIndex = myIndex === 0 ? 1 : 0;
    const peerUid = conv.participants[peerIndex];

    if (blockedUids[peerUid] || conversationBlockedByPeer) {
      showToast('Messaging is unavailable for blocked accounts');
      return;
    }

    const msgId = `dm_${uid.slice(0, 8)}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const cleanText = payload.text.trim().slice(0, 2000);
    if (payload.type === 'text' && !cleanText) return;

    const msgPayload: Record<string, unknown> = {
      id: msgId,
      conversationId: payload.conversationId,
      senderUid: uid,
      type: payload.type,
      text: cleanText,
      status: 'sent',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.mediaUrl) msgPayload.mediaUrl = payload.mediaUrl.slice(0, 600);
    if (payload.mediaName) msgPayload.mediaName = payload.mediaName.slice(0, 160);
    if (payload.mediaMime) msgPayload.mediaMime = payload.mediaMime.slice(0, 120);
    if (typeof payload.mediaSize === 'number' && payload.mediaSize >= 0) {
      msgPayload.mediaSize = Math.round(payload.mediaSize);
    }
    if (typeof payload.mediaDurationSec === 'number' && payload.mediaDurationSec >= 0) {
      msgPayload.mediaDurationSec = Math.min(600, Math.round(payload.mediaDurationSec));
    }
    if (payload.replyTo) {
      msgPayload.replyTo = {
        messageId: payload.replyTo.messageId,
        senderUid: payload.replyTo.senderUid,
        preview: payload.replyTo.preview.slice(0, 160),
        type: payload.replyTo.type.slice(0, 20),
      };
    }
    if (payload.sharedRef) {
      msgPayload.sharedRef = {
        kind: payload.sharedRef.kind,
        itemId: payload.sharedRef.itemId.slice(0, 128),
        title: payload.sharedRef.title.slice(0, 160),
        subtitle: payload.sharedRef.subtitle.slice(0, 240),
        authorName: payload.sharedRef.authorName.slice(0, 80),
        mediaUrl: payload.sharedRef.mediaUrl.slice(0, 600),
      };
    }
    if (payload.forwardedFromUid) {
      msgPayload.forwardedFromUid = payload.forwardedFromUid.slice(0, 128);
    }

    const previewLabel = (() => {
      if (cleanText) return cleanText;
      switch (payload.type) {
        case 'image':
          return '📷 Photo';
        case 'video':
          return '🎥 Video';
        case 'gif':
          return 'GIF';
        case 'audio':
          return '🎤 Voice message';
        case 'file':
          return payload.mediaName ? `📎 ${payload.mediaName}` : '📎 Attachment';
        case 'post':
          return `Shared ${payload.sharedRef?.kind === 'review' ? 'a review' : 'a post'}`;
        case 'reel':
          return '🎬 Shared a reel';
        default:
          return 'Message';
      }
    })().slice(0, 500);

    const nextPeerUnread = Math.min(
      99999,
      (peerIndex === 0 ? conv.unreadP0 : conv.unreadP1) + 1
    );

    const batch = writeBatch(db);
    batch.set(
      doc(db, 'conversations', payload.conversationId, 'messages', msgId),
      msgPayload
    );
    batch.update(convRef, {
      lastMessage: previewLabel,
      lastMessageId: msgId,
      lastMessageType: payload.type,
      lastSenderUid: uid,
      [peerIndex === 0 ? 'unreadP0' : 'unreadP1']: nextPeerUnread,
      hiddenBy: [],
      [myIndex === 0 ? 'typingP0UntilMs' : 'typingP1UntilMs']: 0,
      updatedAt: serverTimestamp(),
    });

    if (
      peerUid &&
      !CURATED_PROFILES[peerUid] &&
      !conv.mutedBy.includes(peerUid)
    ) {
      batch.set(doc(db, 'notifications', `notif_msg_${msgId}`), {
        recipientUid: peerUid,
        actorUid: uid,
        type: 'message',
        conversationId: payload.conversationId,
        message: previewLabel.slice(0, 180) || 'sent you a private message',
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
        `conversations/${payload.conversationId}/messages/${msgId}`
      );
    }
  };

  const handleEditMessage = async (
    conversationId: string,
    messageId: string,
    newText: string
  ) => {
    if (!uid) return;
    const clean = newText.trim().slice(0, 2000);
    if (!clean) return;

    const conv = conversations.find((c) => c.id === conversationId);
    const batch = writeBatch(db);
    batch.update(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: clean,
      editedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (conv && conv.lastMessageId === messageId && conv.lastSenderUid === uid) {
      batch.update(doc(db, 'conversations', conversationId), {
        lastMessage: clean.slice(0, 500),
        lastMessageType: 'text',
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
      showToast('Message updated');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `conversations/${conversationId}/messages/${messageId}`
      );
    }
  };

  const handleDeleteDirectMessage = async (
    conversationId: string,
    messageId: string,
    softDelete = true
  ) => {
    if (!uid) return;
    const conv = conversations.find((c) => c.id === conversationId);
    try {
      if (softDelete) {
        const batch = writeBatch(db);
        batch.update(doc(db, 'conversations', conversationId, 'messages', messageId), {
          deletedForAll: true,
          text: 'This message was deleted',
          mediaUrl: '',
          mediaName: '',
          mediaMime: '',
          mediaSize: 0,
          updatedAt: serverTimestamp(),
        });
        if (conv && conv.lastMessageId === messageId && conv.lastSenderUid === uid) {
          batch.update(doc(db, 'conversations', conversationId), {
            lastMessage: 'Message deleted',
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } else {
        await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
      }
      showToast('Message deleted');
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `conversations/${conversationId}/messages/${messageId}`
      );
    }
  };

  const handleToggleReaction = async (
    conversationId: string,
    messageId: string,
    emoji: string
  ) => {
    if (!requireSignedInProfile() || !uid) return;
    const reactionId = `${messageId}__${uid}`;
    const reactionRef = doc(db, 'conversations', conversationId, 'reactions', reactionId);
    const existing = conversationReactions.find((r) => r.id === reactionId);

    try {
      if (existing && existing.emoji === emoji) {
        await deleteDoc(reactionRef);
      } else if (existing) {
        await updateDoc(reactionRef, {
          emoji,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(reactionRef, {
          id: reactionId,
          conversationId,
          messageId,
          uid,
          emoji,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `conversations/${conversationId}/reactions/${reactionId}`
      );
    }
  };

  const handleTypingSignal = (conversationId: string, isTyping: boolean) => {
    if (!uid) return;
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv || conv.participants.length !== 2) return;
    const myIndex = conv.participants[0] === uid ? 0 : 1;
    const field = myIndex === 0 ? 'typingP0UntilMs' : 'typingP1UntilMs';
    const value = isTyping ? Math.floor(Date.now() + 5000) : 0;

    updateDoc(doc(db, 'conversations', conversationId), {
      [field]: value,
    }).catch(() => {
      // ignore transient typing errors
    });
  };

  const handleToggleMute = async (conversationId: string) => {
    if (!uid) return;
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    const isMuted = conv.mutedBy.includes(uid);
    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        mutedBy: isMuted ? arrayRemove(uid) : arrayUnion(uid),
      });
      showToast(isMuted ? 'Notifications unmuted' : 'Conversation muted');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}`);
    }
  };

  const handleClearChat = async (conversationId: string) => {
    if (!uid) return;
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    const myIndex = conv.participants[0] === uid ? 0 : 1;
    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        [myIndex === 0 ? 'clearedAtMsP0' : 'clearedAtMsP1']: Math.floor(Date.now()),
        [myIndex === 0 ? 'unreadP0' : 'unreadP1']: 0,
      });
      showToast('Chat cleared for you');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}`);
    }
  };

  const handleDeleteConversation = async (conversationId: string) => {
    if (!uid) return;
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    const myIndex = conv.participants[0] === uid ? 0 : 1;
    try {
      await updateDoc(doc(db, 'conversations', conversationId), {
        hiddenBy: arrayUnion(uid),
        [myIndex === 0 ? 'clearedAtMsP0' : 'clearedAtMsP1']: Math.floor(Date.now()),
        [myIndex === 0 ? 'unreadP0' : 'unreadP1']: 0,
      });
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
      }
      showToast('Conversation removed');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `conversations/${conversationId}`);
    }
  };

  const handleToggleBlockUser = async (targetUid: string, conversationId?: string) => {
    if (!requireSignedInProfile() || !uid || targetUid === uid) return;
    const convId = conversationId || [uid, targetUid].sort().join('__');
    const isBlocked = Boolean(blockedUids[targetUid]);

    try {
      const userBlockRef = doc(db, 'users', uid, 'blocked', targetUid);
      const convBlockRef = doc(db, 'conversations', convId, 'blocks', uid);
      const convSnap = await getDoc(doc(db, 'conversations', convId));

      if (isBlocked) {
        await deleteDoc(userBlockRef);
        if (convSnap.exists()) {
          try {
            await deleteDoc(convBlockRef);
          } catch {
            // ignore if block doc absent
          }
        }
        showToast('User unblocked');
      } else {
        await setDoc(userBlockRef, {
          uid,
          targetUid,
          createdAt: serverTimestamp(),
        });
        if (convSnap.exists()) {
          await setDoc(convBlockRef, {
            blockerUid: uid,
            blockedUid: targetUid,
            conversationId: convId,
            createdAt: serverTimestamp(),
          });
        }
        showToast('User blocked');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/blocked/${targetUid}`);
    }
  };

  const handleForwardMessageToUser = async (targetUid: string, msg: DirectMessage) => {
    const convId = await ensureConversationExists(targetUid);
    if (!convId) return;
    await handleSendRichMessage({
      conversationId: convId,
      type: msg.type,
      text: msg.text,
      mediaUrl: msg.mediaUrl,
      mediaName: msg.mediaName,
      mediaMime: msg.mediaMime,
      mediaSize: msg.mediaSize,
      mediaDurationSec: msg.mediaDurationSec,
      sharedRef: msg.sharedRef,
      forwardedFromUid: msg.forwardedFromUid || msg.senderUid,
    });
    showToast('Message forwarded');
  };

  const handleOpenSharedContent = (shared: SharedContentRef) => {
    if (shared.kind === 'post') {
      const found = allPosts.find((p) => p.id === shared.itemId);
      if (found) {
        setActiveTab('home');
        setActiveCommentPostId(found.id);
      } else {
        showToast('This post is no longer available');
      }
      return;
    }
    if (shared.kind === 'review') {
      const found = allReviews.find((r) => r.id === shared.itemId);
      if (found) {
        setActiveTab('home');
        setActiveCommentReviewId(found.id);
      } else {
        showToast('This review is no longer available');
      }
      return;
    }
    if (shared.kind === 'reel') {
      const found = allVideos.find((v) => v.id === shared.itemId);
      if (found) {
        setActiveTab('reels');
      } else {
        showToast('This reel is no longer available');
      }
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
        showToast('Removed from Saved');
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

  const handleTogglePostBookmark = async (post: SocialPost) => {
    if (!requireSignedInProfile() || !uid) return;
    const isSaved = Boolean(bookmarkedIds[post.id]);
    const ref = doc(db, 'users', uid, 'bookmarks', post.id);

    try {
      if (isSaved) {
        await deleteDoc(ref);
        showToast('Removed from Saved');
      } else {
        const batch = writeBatch(db);
        batch.set(ref, {
          uid,
          reviewId: post.id,
          addedAt: serverTimestamp(),
        });
        await batch.commit();
        showToast('Saved post to your profile');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/bookmarks/${post.id}`);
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
    const author = allProfiles[review.authorUid];
    setShareTargetModalState({
      title: 'Share Film Review',
      subtitle: `${review.filmTitle} (${review.filmYear})`,
      shareUrl,
      sharedRef: {
        kind: 'review',
        itemId: review.id,
        title: `${review.filmTitle} Review`.slice(0, 160),
        subtitle: review.reviewText.slice(0, 220),
        authorName: (author?.displayName || 'Critic').slice(0, 80),
        mediaUrl: (review.posterUrl || '').slice(0, 580),
      },
    });
  };

  const handleShareVideo = (video: CinemaVideo) => {
    const shareUrl = `${window.location.origin}/?reel=${video.id}`;
    const author = allProfiles[video.authorUid];
    setShareTargetModalState({
      title: 'Share Reel',
      subtitle: video.title,
      shareUrl,
      sharedRef: {
        kind: 'reel',
        itemId: video.id,
        title: video.title.slice(0, 160),
        subtitle: `${video.filmTitle} · ${video.caption}`.slice(0, 220),
        authorName: (author?.displayName || 'Filmmaker').slice(0, 80),
        mediaUrl: (video.posterUrl || '').slice(0, 580),
      },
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

    if (feedTypeFilter === 'trending') {
      return combined.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.createdAtMs - a.createdAtMs;
      });
    }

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
  const bookmarkedPosts = useMemo(
    () => allPosts.filter((p) => Boolean(bookmarkedIds[p.id])),
    [allPosts, bookmarkedIds]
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

  const unreadMessagesCount = useMemo(() => {
    if (!uid) return 0;
    return conversations.reduce((sum, conv) => {
      if (conv.hiddenBy.includes(uid) || conv.mutedBy.includes(uid)) return sum;
      const myUnread = conv.participants[0] === uid ? conv.unreadP0 : conv.unreadP1;
      return sum + (myUnread || 0);
    }, 0);
  }, [conversations, uid]);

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
      badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined,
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

  const heroSlides = [
    {
      image: '/src/assets/images/hero_neon_cinema_1797309580859.jpg',
      eyebrow: 'Welcome Back!',
      subtitle: "Let's create something amazing today!",
      ctaLabel: 'Explore Now',
      ctaAction: () => setActiveTab('explore'),
    },
    {
      image: '/src/assets/images/hero_studio_prism_1797309581058.jpg',
      eyebrow: 'AI Studio Spotlight',
      subtitle: 'Craft luminous visuals & short film loops in AI Studio.',
      ctaLabel: 'Open AI Studio',
      ctaAction: () => setActiveTab('ai-studio'),
    },
    {
      image: '/src/assets/images/hero_neon_cinema_1797309580859.jpg',
      eyebrow: 'Cinema Reels Live',
      subtitle: 'Watch vertical director cuts and community clips.',
      ctaLabel: 'Watch Reels',
      ctaAction: () => setActiveTab('reels'),
    },
  ] as const;

  const activeHero = heroSlides[heroSlide];

  return (
    <div className="relative min-h-screen bg-[#F4F7FF] dark:bg-[#040713] bg-[radial-gradient(ellipse_at_top,rgba(59,130,246,0.14),transparent_60%)] dark:bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,0.24),transparent_62%)] text-slate-900 dark:text-slate-100 font-sans selection:bg-blue-500/25 dark:selection:bg-sky-500/30 selection:text-blue-900 dark:selection:text-sky-200 overflow-x-hidden transition-colors duration-300">
      {/* Ambient Neon Floating Orbs */}
      {activeTab !== 'reels' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
        >
          <div className="animate-bobble-a absolute -top-28 -left-24 w-96 h-96 rounded-full bg-blue-400/20 dark:bg-blue-600/22 blur-3xl" />
          <div className="animate-bobble-b absolute top-1/3 -right-24 w-[28rem] h-[28rem] rounded-full bg-violet-400/15 dark:bg-violet-600/18 blur-3xl" />
          <div className="animate-bobble-a absolute -bottom-32 left-1/3 w-80 h-80 rounded-full bg-sky-400/15 dark:bg-sky-500/12 blur-3xl" />
        </div>
      )}

      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 bottom-0 w-64 bobble-sidebar border-r border-indigo-200/80 dark:border-sky-400/15 flex-col justify-between p-4 z-30 overflow-y-auto">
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
                className="w-10 h-10 rounded-2xl object-cover shadow-lg shadow-blue-900/30 dark:shadow-blue-900/60 group-hover:scale-105 transition-transform shrink-0 ring-1 ring-blue-500/30"
              />
              <div className="min-w-0">
                <span className="block font-display text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate">
                  Magic Blue
                </span>
                <span className="block text-[10px] text-blue-600 dark:text-sky-400 font-semibold uppercase tracking-wider truncate">
                  {themeMode === 'dark' ? 'Midnight Neon' : 'Daylight Glass'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'))
              }
              title={
                themeMode === 'dark'
                  ? 'Switch to Light Mode'
                  : 'Switch to Midnight Dark Mode'
              }
              aria-label="Toggle Light/Dark theme"
              className="bobble-btn p-2.5 bg-white/80 dark:bg-[#0D1633] border border-indigo-200 dark:border-sky-400/25 hover:border-blue-500 dark:hover:border-sky-400/60 text-blue-600 dark:text-sky-300 shrink-0"
            >
              {themeMode === 'dark' ? (
                <Sun className="w-4 h-4" />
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
                      ? 'bg-gradient-to-r from-blue-600/15 via-indigo-500/15 to-violet-500/15 dark:from-blue-600/30 dark:via-indigo-600/25 dark:to-violet-600/25 text-blue-700 dark:text-white border-blue-500/40 dark:border-sky-400/45 shadow-sm shadow-blue-900/20'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-50/90 dark:hover:bg-[#0D1633]/90 hover:text-slate-900 dark:hover:text-white border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold tabular-nums ${
                        item.id === 'notifications' || item.id === 'messages'
                          ? 'neon-cta text-white'
                          : item.id === 'admin'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-indigo-100 dark:bg-[#132048] text-blue-700 dark:text-sky-300 border border-indigo-200 dark:border-sky-400/20'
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
              className="bobble-btn neon-cta w-full py-2.5 px-4 text-white font-semibold text-sm flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Create Post</span>
            </button>

            <button
              type="button"
              onClick={openVideoUploader}
              className="bobble-btn w-full py-2 px-4 bg-white/80 dark:bg-[#0D1633]/90 hover:bg-indigo-50 dark:hover:bg-[#15224A] border border-indigo-200 dark:border-sky-400/25 hover:border-blue-400 dark:hover:border-sky-400/50 text-blue-700 dark:text-sky-300 font-semibold text-xs flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Video Reel</span>
            </button>
          </div>
        </div>

        {/* Account Footer */}
        <div className="pt-3 mt-3 border-t border-indigo-200/80 dark:border-sky-400/15">
          {currentProfile ? (
            <div className="flex items-center gap-2.5 p-2 rounded-2xl hover:bg-indigo-50 dark:hover:bg-[#0D1633] transition-colors">
              <Avatar
                user={currentProfile}
                size="sm"
                onClick={() => openProfile(currentProfile.uid)}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {currentProfile.displayName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                  @{currentProfile.username}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                title="Account & Sign Out"
                className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-indigo-100 dark:hover:bg-[#132048] transition-colors shrink-0"
                aria-label="Account options"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsAuthModalOpen(true)}
              className="bobble-btn w-full py-2.5 px-3.5 bg-white/85 dark:bg-[#0D1633] hover:bg-indigo-50 dark:hover:bg-[#15224A] border border-indigo-200 dark:border-sky-400/25 text-sm font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2"
            >
              <LogIn className="w-4 h-4 text-blue-600 dark:text-sky-400" />
              <span>Sign In with Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Top Header */}
      {activeTab !== 'reels' && (
        <header className="md:hidden sticky top-0 z-30 bobble-sidebar border-b border-indigo-200/80 dark:border-sky-400/15 px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setMobileSettingsOpen(false);
              }}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <img
                src="/assets/aistudio/file_00000000af5c8211929f0c36b032e656_cd083482.png"
                alt="Magic Blue"
                className="w-10 h-10 rounded-2xl object-cover shadow-lg shadow-blue-600/35 dark:shadow-blue-500/40 shrink-0 ring-1 ring-blue-400/40"
              />
              <div className="min-w-0">
                <span className="block font-display font-bold text-lg text-slate-900 dark:text-white tracking-tight leading-tight truncate">
                  Magic Blue
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-300/80 tracking-wide truncate">
                  Create · Explore · Share
                </span>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('notifications');
                  setMobileSettingsOpen(false);
                }}
                className={`relative bobble-btn w-10 h-10 rounded-full flex items-center justify-center border ${
                  activeTab === 'notifications'
                    ? 'neon-cta text-white border-transparent'
                    : 'bg-white/85 dark:bg-[#0D1633]/90 border-indigo-200 dark:border-sky-400/25 text-slate-700 dark:text-slate-100'
                }`}
                aria-label="Notifications"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-mono font-bold text-white flex items-center justify-center shadow ring-2 ring-white dark:ring-[#040713]">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setMobileSettingsOpen((v) => !v)}
                className={`bobble-btn w-10 h-10 rounded-full flex items-center justify-center border ${
                  mobileSettingsOpen
                    ? 'neon-cta text-white border-transparent'
                    : 'bg-white/85 dark:bg-[#0D1633]/90 border-indigo-200 dark:border-sky-400/25 text-slate-700 dark:text-slate-100'
                }`}
                aria-label="Settings and account menu"
                aria-expanded={mobileSettingsOpen}
                title="Settings & Account"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Mobile Quick Settings & Shortcuts Panel */}
          {mobileSettingsOpen && (
            <div className="mt-2.5 bobble-surface p-3 space-y-1.5 animate-page-enter">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setThemeMode((m) => (m === 'dark' ? 'light' : 'dark'));
                    setMobileSettingsOpen(false);
                  }}
                  className="bobble-btn bobble-subcard min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2"
                >
                  {themeMode === 'dark' ? (
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <Moon className="w-4 h-4 text-blue-600 shrink-0" />
                  )}
                  <span className="truncate">
                    {themeMode === 'dark' ? 'Light Mode' : 'Dark Mode'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('messages');
                    setMobileSettingsOpen(false);
                  }}
                  className="bobble-btn bobble-subcard min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 truncate">
                    <MessageSquare className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                    <span>Messages</span>
                  </span>
                  {unreadMessagesCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full neon-cta text-[10px] font-mono font-bold text-white">
                      {unreadMessagesCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ai-studio');
                    setMobileSettingsOpen(false);
                  }}
                  className="bobble-btn bobble-subcard min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2"
                >
                  <Wand2 className="w-4 h-4 text-violet-500 dark:text-violet-300 shrink-0" />
                  <span className="truncate">AI Studio</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsAuthModalOpen(true);
                    setMobileSettingsOpen(false);
                  }}
                  className="bobble-btn bobble-subcard min-h-[44px] px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2"
                >
                  <LogIn className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">
                    {currentProfile ? 'Account' : 'Sign In'}
                  </span>
                </button>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('admin');
                    setMobileSettingsOpen(false);
                  }}
                  className="bobble-btn bobble-subcard w-full min-h-[42px] px-3 py-2 text-xs font-semibold text-amber-600 dark:text-amber-300 flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Open Admin Console</span>
                </button>
              )}
            </div>
          )}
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
              : 'max-w-5xl gap-8 px-3 sm:px-6 pt-3 pb-28 md:py-6'
          }`}
        >
          {/* Center Column */}
          <main
            className={
              activeTab === 'reels'
                ? 'flex-1 h-full w-full min-w-0'
                : activeTab === 'messages'
                  ? 'flex-1 max-w-4xl mx-auto w-full min-w-0 space-y-5'
                  : 'flex-1 max-w-2xl mx-auto w-full min-w-0 space-y-5'
            }
          >
            {/* Desktop Top Bar (Search + AI Studio + Notifications + Profile/Account) */}
            {activeTab !== 'reels' && (
              <div className="hidden md:flex items-center justify-between gap-3 sticky top-3 z-20 bobble-surface px-3.5 py-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveTab('explore');
                  }}
                  className="flex-1 flex items-center gap-2 relative"
                >
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search creators, films, posts, or #tags..."
                    className="w-full bobble-subcard pl-9 pr-10 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('ai-studio')}
                    title="Jump to AI Studio"
                    aria-label="Open AI Studio"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-violet-600 dark:text-violet-300 hover:bg-violet-500/15 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                </form>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('messages')}
                    className={`relative bobble-btn p-2.5 border ${
                      activeTab === 'messages'
                        ? 'neon-cta text-white border-transparent'
                        : 'bg-indigo-50/80 dark:bg-[#0B1228] border-indigo-200 dark:border-sky-400/20 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                    }`}
                    aria-label="Messages"
                    title="Messages"
                  >
                    <MessageSquare className="w-4 h-4" />
                    {unreadMessagesCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 text-[10px] font-mono font-bold text-white flex items-center justify-center">
                        {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('notifications')}
                    className={`relative bobble-btn p-2.5 border ${
                      activeTab === 'notifications'
                        ? 'neon-cta text-white border-transparent'
                        : 'bg-indigo-50/80 dark:bg-[#0B1228] border-indigo-200 dark:border-sky-400/20 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                    }`}
                    aria-label="Notifications"
                    title="Notifications"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 text-[10px] font-mono font-bold text-white flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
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
                    className="bobble-btn flex items-center gap-2 pl-1.5 pr-3 py-1 bg-indigo-50/80 dark:bg-[#0B1228] border border-indigo-200 dark:border-sky-400/20 hover:border-blue-400"
                    aria-label="Open profile or account"
                  >
                    <Avatar user={currentProfile} size="xs" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {currentProfile
                        ? currentProfile.displayName.split(' ')[0]
                        : 'Sign In'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* ==================== HOME FEED (SEARCH + HERO + FILTERS + CREATE + FEED) ==================== */}
            {activeTab === 'home' && (
              <div className="space-y-4 animate-page-enter">
                {/* Mobile Front-Page Rounded Search Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveTab('explore');
                  }}
                  className="md:hidden relative flex items-center"
                >
                  <Search className="w-4 h-4 text-slate-400 dark:text-sky-300/80 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search anything..."
                    className="w-full bobble-surface rounded-full pl-11 pr-12 py-3 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-400 focus:outline-none focus:border-blue-500 dark:focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('ai-studio')}
                    title="Open AI Studio"
                    aria-label="Open AI Studio"
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-blue-600 dark:text-sky-300 hover:bg-blue-500/15 transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                  </button>
                </form>

                {/* 1. Welcome Hero Banner + External Dots */}
                <div className="space-y-2.5">
                  <section className="relative rounded-3xl overflow-hidden border border-indigo-300/60 dark:border-sky-400/35 shadow-2xl shadow-blue-950/35 dark:shadow-blue-950/75 bg-gradient-to-br from-blue-900 via-indigo-950 to-violet-950 animate-gradient-shift">
                    <img
                      src={activeHero.image}
                      alt={activeHero.eyebrow}
                      className="absolute inset-0 w-full h-full object-cover object-right opacity-85 transition-opacity duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#061133] via-[#0B1B4D]/88 to-transparent" />

                    <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between min-h-[180px] sm:min-h-[215px]">
                      <div className="max-w-[78%] sm:max-w-md space-y-2 my-auto">
                        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight">
                          {heroSlide === 0 && currentProfile
                            ? `Welcome Back, ${currentProfile.displayName.split(' ')[0]}!`
                            : activeHero.eyebrow}
                        </h1>
                        <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
                          {activeHero.subtitle}
                        </p>
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={activeHero.ctaAction}
                            className="bobble-btn neon-cta px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2"
                          >
                            <span>{activeHero.ctaLabel}</span>
                            <ArrowRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Carousel Pagination Dots Below Hero */}
                  <div
                    className="flex items-center justify-center gap-1.5"
                    role="tablist"
                    aria-label="Hero showcase slides"
                  >
                    {heroSlides.map((slide, idx) => (
                      <button
                        key={slide.eyebrow}
                        type="button"
                        onClick={() => setHeroSlide(idx as 0 | 1 | 2)}
                        aria-label={`Show ${slide.eyebrow}`}
                        className={`h-2 rounded-full transition-all ${
                          heroSlide === idx
                            ? 'w-5 bg-blue-600 dark:bg-white shadow-sm shadow-sky-400/50'
                            : 'w-2 bg-slate-300 dark:bg-white/30 hover:bg-blue-400 dark:hover:bg-white/60'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* 2. Category Filter Pills Row */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {(
                    [
                      { id: 'all', label: 'All Activity', icon: LayoutGrid },
                      { id: 'posts', label: 'Photos & Clips', icon: ImageIcon },
                      { id: 'reviews', label: 'Film Reviews', icon: Clapperboard },
                      { id: 'trending', label: 'Trending', icon: TrendingUp },
                    ] as const
                  ).map((f) => {
                    const Icon = f.icon;
                    const isActive = feedMode === 'discover' && feedTypeFilter === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          if (feedMode !== 'discover') switchFeedMode('discover');
                          setFeedTypeFilter(f.id);
                        }}
                        className={`bobble-btn shrink-0 min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap ${
                          isActive
                            ? 'neon-cta text-white border-transparent'
                            : 'bg-white/85 dark:bg-[#0B1228]/85 text-slate-600 dark:text-slate-200 border-indigo-200/80 dark:border-sky-400/20 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{f.label}</span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setFeedTypeFilter('all');
                      switchFeedMode('following');
                    }}
                    className={`bobble-btn shrink-0 min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap ${
                      feedMode === 'following'
                        ? 'neon-cta text-white border-transparent'
                        : 'bg-white/85 dark:bg-[#0B1228]/85 text-slate-600 dark:text-slate-200 border-indigo-200/80 dark:border-sky-400/20 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Following</span>
                  </button>
                </div>

                {/* 3. Unified 4-Column Quick Create Bar */}
                <section
                  aria-label="Quick create shortcuts"
                  className="bobble-surface grid grid-cols-4 divide-x divide-indigo-200/70 dark:divide-sky-400/15 py-3.5 px-1"
                >
                  <button
                    type="button"
                    onClick={openCreateHub}
                    className="bobble-btn flex flex-col items-center justify-center gap-1.5 px-1 py-1 group"
                  >
                    <span className="w-11 h-11 rounded-full bg-gradient-to-br from-sky-400 via-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/40 group-hover:scale-105 transition-transform">
                      <ImageIcon className="w-5 h-5" />
                    </span>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      Photo
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={openVideoUploader}
                    className="bobble-btn flex flex-col items-center justify-center gap-1.5 px-1 py-1 group"
                  >
                    <span className="w-11 h-11 rounded-full bg-gradient-to-br from-cyan-400 via-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-cyan-500/35 group-hover:scale-105 transition-transform">
                      <Play className="w-5 h-5 fill-white/90" />
                    </span>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      Video
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openComposerForFilm(null)}
                    className="bobble-btn flex flex-col items-center justify-center gap-1.5 px-1 py-1 group"
                  >
                    <span className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-500 via-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-lg shadow-indigo-500/40 group-hover:scale-105 transition-transform">
                      <PenLine className="w-5 h-5" />
                    </span>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      Review
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('ai-studio')}
                    className="bobble-btn flex flex-col items-center justify-center gap-1.5 px-1 py-1 group"
                  >
                    <span className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500 via-violet-600 to-fuchsia-600 text-white flex items-center justify-center shadow-lg shadow-violet-500/40 group-hover:scale-105 transition-transform">
                      <Sparkles className="w-5 h-5" />
                    </span>
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                      AI Studio
                    </span>
                  </button>
                </section>

                {/* Feed Cards */}
                {isFeedLoading ? (
                  <div className="space-y-4">
                    <ReviewSkeleton />
                    <ReviewSkeleton />
                  </div>
                ) : displayedFeedItems.length === 0 ? (
                  <div className="bobble-surface p-10 text-center space-y-3">
                    <Clapperboard className="w-10 h-10 text-blue-500/60 dark:text-sky-400/60 mx-auto" />
                    <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Your Following feed is quiet
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xs mx-auto">
                      Follow creators and cinephiles in Explore or Discover to see their posts and film reviews here.
                    </p>
                    <button
                      type="button"
                      onClick={() => switchFeedMode('discover')}
                      className="bobble-btn neon-cta px-5 py-2.5 text-white font-semibold text-sm"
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
                            isBookmarked={Boolean(bookmarkedIds[post.id])}
                            onToggleFollow={handleToggleFollow}
                            onToggleLike={handleTogglePostLike}
                            onToggleBookmark={handleTogglePostBookmark}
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
                            className="bobble-btn bobble-surface w-full py-3 hover:border-blue-400 dark:hover:border-sky-400/50 text-sm font-semibold text-blue-600 dark:text-sky-400"
                          >
                            Load more posts &amp; reviews
                          </button>
                        )}
                      </div>
                    )}

                    {!hasMoreFeedItems && displayedFeedItems.length > 0 && (
                      <div className="text-center py-6 text-xs text-slate-500 flex items-center justify-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-blue-500 dark:text-sky-400/80" />
                        <span>End of the feed — you’re all caught up</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ==================== EXPLORE (CREATORS, TRENDING POSTS & FILMS) ==================== */}
            {activeTab === 'explore' && (
              <div className="space-y-5 animate-page-enter">
                <div className="space-y-3">
                  <div className="relative">
                    <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Explore creators, trending posts, films, or #tags..."
                      className="w-full bobble-surface focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none pl-12 pr-10 py-3.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-indigo-100 dark:hover:bg-[#132048]"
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
                              ? 'neon-cta text-white border-transparent font-semibold'
                              : 'bg-white/80 dark:bg-[#0B1228] text-slate-700 dark:text-slate-300 border-indigo-200 dark:border-sky-400/20 hover:border-blue-400 dark:hover:border-sky-400/50 hover:text-blue-600 dark:hover:text-sky-300'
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
                            ? 'bg-gradient-to-r from-blue-600/20 to-violet-600/20 dark:from-blue-600/35 dark:to-violet-600/35 text-blue-700 dark:text-white border-blue-500/45 dark:border-sky-400/50'
                            : 'bg-white/80 dark:bg-[#0B1228] text-slate-600 dark:text-slate-400 border-indigo-200 dark:border-sky-400/20 hover:text-slate-900 dark:hover:text-white'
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
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-sans flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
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
                              className="bobble-surface hover:border-blue-400/50 dark:hover:border-sky-400/45 p-3.5 flex items-center justify-between gap-2.5 transition-all"
                            >
                              <div
                                onClick={() => openProfile(u.uid)}
                                className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                              >
                                <Avatar user={u} size="md" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                                      {u.displayName}
                                    </p>
                                    {u.verified && (
                                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                                    )}
                                  </div>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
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
                                    className="bobble-btn p-2 bg-indigo-50 dark:bg-[#080E22] hover:bg-blue-500/15 border border-indigo-200 dark:border-sky-400/20 text-blue-600 dark:text-sky-300"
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
                                      ? 'bg-indigo-50 dark:bg-[#132048] text-slate-700 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-[#192B5C] border-indigo-200 dark:border-sky-400/20'
                                      : 'neon-cta text-white border-transparent'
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
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-sans px-1 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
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
                              isBookmarked={Boolean(bookmarkedIds[post.id])}
                              onToggleFollow={handleToggleFollow}
                              onToggleLike={handleTogglePostLike}
                              onToggleBookmark={handleTogglePostBookmark}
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
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-sans px-1">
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
                              className="bobble-surface hover:border-blue-400/50 dark:hover:border-sky-400/45 overflow-hidden flex flex-col group transition-all"
                            >
                              <button
                                type="button"
                                onClick={() => setActiveFilmId(film.id)}
                                className="relative aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-[#050914] text-left"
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
                                    className="font-display text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-sky-400 text-left line-clamp-1 transition-colors"
                                  >
                                    {film.title}
                                  </button>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                    <span className="font-mono">{film.year}</span> · {film.director}
                                  </p>
                                </div>
                                <div className="flex items-center justify-between pt-1 border-t border-indigo-100 dark:border-sky-400/15">
                                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                    {stat
                                      ? `${stat.count} ${stat.count === 1 ? 'review' : 'reviews'}`
                                      : 'No reviews'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleWatchlist(film)}
                                    className={`text-xs font-semibold transition-colors ${
                                      inWatchlist
                                        ? 'text-blue-600 dark:text-sky-400'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-sans px-1">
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
                presenceMap={presenceMap}
                conversations={conversations}
                activeConversationId={activeConversationId}
                messages={directMessages}
                reactions={conversationReactions}
                blockedUids={blockedUids}
                conversationBlockedByPeer={conversationBlockedByPeer}
                onSelectConversation={setActiveConversationId}
                onStartConversation={handleStartConversation}
                onSendRichMessage={handleSendRichMessage}
                onEditMessage={handleEditMessage}
                onDeleteMessage={handleDeleteDirectMessage}
                onToggleReaction={handleToggleReaction}
                onTypingSignal={handleTypingSignal}
                onToggleMute={handleToggleMute}
                onClearChat={handleClearChat}
                onDeleteConversation={handleDeleteConversation}
                onToggleBlockUser={handleToggleBlockUser}
                onForwardMessageToUser={handleForwardMessageToUser}
                onReportUser={(targetProfile) =>
                  setReportTarget({
                    targetType: 'user',
                    targetId: targetProfile.uid,
                    targetLabel: `@${targetProfile.username}`,
                    targetAuthorUid: targetProfile.uid,
                  })
                }
                onOpenSharedContent={handleOpenSharedContent}
                onOpenProfile={openProfile}
                onRequestAuth={() => setIsAuthModalOpen(true)}
              />
            )}

            {/* ==================== NOTIFICATIONS ==================== */}
            {activeTab === 'notifications' && (
              <div className="space-y-4 animate-page-enter">
                <div className="flex items-center justify-between px-1">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                      Notifications
                    </h1>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Likes, comments, follows, and direct messages
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      className="bobble-btn inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/15 hover:bg-blue-500/25 text-blue-700 dark:text-sky-300 text-xs font-semibold"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark all read
                    </button>
                  )}
                </div>

                {!currentProfile ? (
                  <div className="bobble-surface p-8 text-center space-y-3">
                    <Bell className="w-9 h-9 text-blue-500/50 dark:text-sky-400/50 mx-auto" />
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Sign in with Google to receive live alerts for likes, comments, follows, and messages.
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsAuthModalOpen(true)}
                      className="bobble-btn neon-cta px-5 py-2.5 text-white text-sm font-semibold"
                    >
                      Sign In
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="bobble-surface p-10 text-center space-y-2">
                    <Bell className="w-9 h-9 text-blue-500/50 dark:text-sky-400/50 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No notifications yet
                    </p>
                    <p className="text-xs text-slate-500">
                      Publish a post, review, or video reel to start connecting.
                    </p>
                  </div>
                ) : (
                  <div className="bobble-surface divide-y divide-indigo-100 dark:divide-sky-400/15 overflow-hidden">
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
                          className={`p-4 flex items-center gap-3.5 cursor-pointer transition-colors hover:bg-indigo-50/80 dark:hover:bg-[#132048]/60 ${
                            !n.read ? 'bg-blue-500/10' : ''
                          }`}
                        >
                          <Avatar user={actor} size="md" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-slate-700 dark:text-slate-200 leading-snug">
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {actor.displayName}
                              </span>{' '}
                              {n.message}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                              {n.createdAtLabel}
                            </p>
                          </div>
                          {reviewRef && (
                            <div className="w-10 aspect-[3/4] rounded overflow-hidden border border-indigo-200 dark:border-sky-400/20 shrink-0">
                              <FilmPosterImage
                                posterUrl={reviewRef.posterUrl}
                                title={reviewRef.filmTitle}
                                className="w-full h-full"
                              />
                            </div>
                          )}
                          {!n.read && (
                            <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 shrink-0" />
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
              <div className="space-y-5 animate-page-enter">
                <div className="bobble-surface overflow-hidden">
                  <div className="h-28 bg-gradient-to-r from-blue-600 via-indigo-700 to-violet-700 animate-gradient-shift border-b border-indigo-200 dark:border-sky-400/20 relative">
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(56,189,248,0.35),transparent_55%)]" />
                  </div>
                  <div className="px-5 pb-5">
                    <div className="flex items-end justify-between -mt-10 mb-3.5 gap-3 relative z-10">
                      <Avatar
                        user={viewedUser}
                        size="lg"
                        className="ring-4 ring-white dark:ring-[#0B1228]"
                      />
                      <div className="flex items-center gap-2 pb-1 flex-wrap justify-end">
                        {isViewingOwnProfile ? (
                          <button
                            type="button"
                            onClick={() => setIsEditProfileOpen(true)}
                            className="bobble-btn px-4 py-2 bg-white dark:bg-[#0D1633] hover:bg-indigo-50 dark:hover:bg-[#15234C] border border-indigo-200 dark:border-sky-400/25 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                            Edit Profile
                          </button>
                        ) : (
                          <>
                            {!viewedUser.isEditorial && (
                              <button
                                type="button"
                                onClick={() => handleStartConversation(viewedUser.uid)}
                                className="bobble-btn px-3.5 py-2 bg-white dark:bg-[#0D1633] hover:bg-indigo-50 dark:hover:bg-[#15234C] border border-indigo-200 dark:border-sky-400/25 text-xs sm:text-sm font-semibold text-blue-600 dark:text-sky-300 inline-flex items-center gap-1.5"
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
                                  ? 'bg-indigo-50 dark:bg-[#132048] text-slate-700 dark:text-slate-200 hover:bg-indigo-100 dark:hover:bg-[#192B5C] border-indigo-200 dark:border-sky-400/25'
                                  : 'neon-cta text-white border-transparent'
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
                                className="bobble-btn p-2 bg-white dark:bg-[#0D1633] hover:bg-indigo-50 dark:hover:bg-[#15234C] border border-indigo-200 dark:border-sky-400/25 text-slate-500 dark:text-slate-400 hover:text-amber-500 dark:hover:text-amber-300"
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
                        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                          {viewedUser.displayName}
                        </h1>
                        {viewedUser.verified && (
                          <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                        )}
                        {viewedUser.suspended && (
                          <span className="text-xs font-semibold text-red-500 dark:text-red-400">
                            · Suspended
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        @{viewedUser.username}
                      </p>
                    </div>

                    {viewedUser.bio && (
                      <p className="text-sm text-slate-700 dark:text-slate-200 mt-3 leading-relaxed">
                        {viewedUser.bio}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 text-xs text-slate-500 dark:text-slate-400">
                      {viewedUser.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                          {viewedUser.location}
                        </span>
                      )}
                      {viewedUser.favoriteDirector && (
                        <span className="inline-flex items-center gap-1">
                          <Clapperboard className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
                          Favorite Director: {viewedUser.favoriteDirector}
                        </span>
                      )}
                    </div>

                    {viewedUser.favoriteFilms && viewedUser.favoriteFilms.length > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                        <span className="text-slate-400 dark:text-slate-500 uppercase tracking-wider text-[10px] font-semibold mr-2">
                          Favorites
                        </span>
                        {viewedUser.favoriteFilms.join(' · ')}
                      </p>
                    )}

                    <div className="grid grid-cols-4 gap-2 mt-5 pt-4 border-t border-indigo-100 dark:border-sky-400/15 text-center">
                      <button
                        type="button"
                        onClick={() => setProfileSection('posts')}
                        className="bobble-subcard hover:border-blue-400 dark:hover:border-sky-400/40 py-2.5 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                          {profilePosts.length + profileReviews.length}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Posts</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setProfileSection('reels')}
                        className="bobble-subcard hover:border-blue-400 dark:hover:border-sky-400/40 py-2.5 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                          {profileVideos.length}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Reels</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openFollowersModal('followers', viewedUser)}
                        className="bobble-subcard hover:border-blue-400 dark:hover:border-sky-400/40 py-2.5 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                          {viewedUser.followersCount.toLocaleString()}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Followers</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void openFollowersModal('following', viewedUser)}
                        className="bobble-subcard hover:border-blue-400 dark:hover:border-sky-400/40 py-2.5 transition-colors"
                      >
                        <p className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                          {viewedUser.followingCount}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Following</p>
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
                          ? 'neon-cta text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Posts ({profilePosts.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSection('reviews')}
                      className={`bobble-btn px-3 py-1.5 text-xs font-semibold ${
                        profileSection === 'reviews'
                          ? 'neon-cta text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Reviews ({profileReviews.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSection('reels')}
                      className={`bobble-btn px-3 py-1.5 text-xs font-semibold ${
                        profileSection === 'reels'
                          ? 'neon-cta text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                              ? 'neon-cta text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          Watchlist ({watchlistEntries.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setProfileSection('bookmarks')}
                          className={`bobble-btn px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${
                            profileSection === 'bookmarks'
                              ? 'neon-cta text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Bookmark className="w-3 h-3" />
                          Saved ({bookmarkedReviews.length + bookmarkedPosts.length})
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
                            ? 'bg-indigo-100 dark:bg-[#132048] text-blue-600 dark:text-sky-400'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                            ? 'bg-indigo-100 dark:bg-[#132048] text-blue-600 dark:text-sky-400'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                      <ImageIcon className="w-8 h-8 text-blue-500/50 dark:text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        No photo or studio posts yet
                      </p>
                      {isViewingOwnProfile && (
                        <button
                          type="button"
                          onClick={openCreateHub}
                          className="bobble-btn neon-cta px-4 py-2 text-white text-xs font-semibold"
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
                            isBookmarked={Boolean(bookmarkedIds[post.id])}
                            onToggleFollow={handleToggleFollow}
                            onToggleLike={handleTogglePostLike}
                            onToggleBookmark={handleTogglePostBookmark}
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
                      <VideoIcon className="w-8 h-8 text-blue-500/50 dark:text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                        No video reels uploaded yet
                      </p>
                      {isViewingOwnProfile && (
                        <button
                          type="button"
                          onClick={openVideoUploader}
                          className="bobble-btn neon-cta px-4 py-2 text-white text-xs font-semibold"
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
                          className="group bobble-surface hover:border-blue-400 dark:hover:border-sky-400/50 overflow-hidden text-left transition-all"
                        >
                          <div className="relative aspect-video bg-slate-900 overflow-hidden">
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
                              <div className="w-10 h-10 rounded-full neon-cta flex items-center justify-center">
                                <Play className="w-4 h-4 text-white fill-white ml-0.5" />
                              </div>
                            </div>
                          </div>
                          <div className="p-3 space-y-1">
                            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white line-clamp-1 group-hover:text-blue-600 dark:group-hover:text-sky-400 transition-colors">
                              {vid.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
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
                      <FilmIcon className="w-8 h-8 text-blue-500/50 dark:text-sky-400/50 mx-auto" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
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
                              className="aspect-[3/4] w-full overflow-hidden bg-slate-100 dark:bg-[#050914]"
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
                              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {item.filmTitle}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                <span className="font-mono">{item.filmYear}</span> · {item.filmDirector}
                              </p>
                              <button
                                type="button"
                                onClick={() => handleToggleWatchlist(catalogFilm)}
                                className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:text-indigo-500 dark:hover:text-sky-300 pt-1"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                ) : activeProfileReviews.length === 0 &&
                  (profileSection !== 'bookmarks' || bookmarkedPosts.length === 0) ? (
                  <div className="bobble-surface p-10 text-center space-y-2">
                    <Bookmark className="w-8 h-8 text-blue-500/50 dark:text-sky-400/50 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      {profileSection === 'bookmarks'
                        ? 'No saved posts or reviews yet'
                        : 'No film reviews logged yet'}
                    </p>
                  </div>
                ) : profileLayout === 'grid' && activeProfileReviews.length > 0 ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {activeProfileReviews.map((review) => (
                      <button
                        key={review.id}
                        type="button"
                        onClick={() => setActiveCommentReviewId(review.id)}
                        className="group relative aspect-[3/4] rounded-2xl overflow-hidden bg-slate-900 border border-indigo-200 dark:border-sky-400/20 text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                          <p className="font-mono text-[10px] text-sky-300 truncate">
                            {review.filmYear} · {review.filmDirector}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {profileSection === 'bookmarks' &&
                      bookmarkedPosts.map((post) => {
                        const author = allProfiles[post.authorUid] || viewedUser;
                        const isLiked = post.isEditorial
                          ? Boolean(editorialPostLikes[post.id])
                          : Boolean(firestorePostLikes[post.id]);
                        return (
                          <PostCard
                            key={`saved_${post.id}`}
                            post={post}
                            author={author}
                            currentUid={uid}
                            isFollowing={isFollowingUid(author.uid)}
                            isLiked={isLiked}
                            isBookmarked={Boolean(bookmarkedIds[post.id])}
                            onToggleFollow={handleToggleFollow}
                            onToggleLike={handleTogglePostLike}
                            onToggleBookmark={handleTogglePostBookmark}
                            onOpenComments={setActiveCommentPostId}
                            onShare={handleSharePost}
                            onOpenProfile={openProfile}
                            onTagClick={openHashtagSearch}
                            onDeletePost={handleDeletePost}
                          />
                        );
                      })}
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
                      <Sparkles className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        AI Studio &amp; Reels
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reels')}
                      className="text-xs text-blue-600 dark:text-sky-400 hover:underline font-medium"
                    >
                      Watch reels
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Generate visuals and short clips in AI Studio, or swipe vertically through community Video Reels.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ai-studio')}
                      className="bobble-btn neon-cta flex-1 py-2 px-3 text-white text-xs font-semibold"
                    >
                      Open AI Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('reels')}
                      className="bobble-btn py-2 px-3 bg-indigo-50 dark:bg-[#080E22] hover:bg-indigo-100 dark:hover:bg-[#132048] border border-indigo-200 dark:border-sky-400/20 text-blue-700 dark:text-sky-300 text-xs font-semibold"
                    >
                      Reels
                    </button>
                  </div>
                </div>

                {/* Featured Screenings */}
                <div className="bobble-surface p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      Curated Program
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchFilter('films');
                        setSearchQuery('');
                        setActiveTab('explore');
                      }}
                      className="text-xs text-blue-600 dark:text-sky-400 hover:underline font-medium"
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
                          className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-indigo-50/90 dark:hover:bg-[#080E22]/90 transition-colors text-left group"
                        >
                          <div className="w-11 aspect-[3/4] rounded-md overflow-hidden border border-indigo-200 dark:border-sky-400/20 shrink-0">
                            <FilmPosterImage
                              posterUrl={film.posterUrl}
                              title={film.title}
                              className="w-full h-full"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-sky-400 truncate transition-colors">
                              {film.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              <span className="font-mono">{film.year}</span> · {film.director}
                            </p>
                            {stat && (
                              <p className="font-mono text-[11px] text-blue-600 dark:text-sky-400 mt-0.5 tabular-nums">
                                {stat.count} {stat.count === 1 ? 'review' : 'reviews'}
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
                    <Hash className="w-4 h-4 text-blue-600 dark:text-sky-400" />
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Trending Topics
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TRENDING_FILM_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => openHashtagSearch(tag)}
                        className="bobble-btn px-2.5 py-1 bg-indigo-50 dark:bg-[#080E22] hover:bg-blue-500/15 border border-indigo-200 dark:border-sky-400/20 hover:border-blue-400 dark:hover:border-sky-400/45 text-xs text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-sky-300"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Creators to Follow */}
                <div className="bobble-surface p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Creators to Follow
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchFilter('creators');
                        setSearchQuery('');
                        setActiveTab('explore');
                      }}
                      className="text-xs text-blue-600 dark:text-sky-400 hover:underline font-medium"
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
                              <p className="text-xs font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-sky-400 truncate transition-colors">
                                {u.displayName}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                @{u.username}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleFollow(u.uid)}
                            className={`bobble-btn shrink-0 px-3 py-1 text-[11px] font-semibold border ${
                              following
                                ? 'bg-indigo-50 dark:bg-[#132048] text-slate-700 dark:text-slate-300 border-indigo-200 dark:border-sky-400/20'
                                : 'neon-cta text-white border-transparent'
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
          className="bobble-btn neon-cta fixed bottom-24 md:bottom-8 right-4 sm:right-6 z-30 px-3.5 py-2.5 text-white text-xs font-semibold border border-sky-300/30 flex items-center gap-1.5"
          aria-label="Scroll back to top"
        >
          <ArrowUp className="w-4 h-4" />
          <span>Scroll Up</span>
        </button>
      )}

      {/* Floating Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-2.5 left-3 right-3 z-30 bobble-sidebar border border-indigo-200/90 dark:border-sky-400/30 rounded-[28px] px-1.5 py-1 shadow-2xl shadow-blue-950/35 dark:shadow-blue-950/85"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6 items-center max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-2xl transition-colors relative ${
              activeTab === 'home'
                ? 'text-blue-600 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[9.5px] mt-0.5 font-semibold whitespace-nowrap">Home</span>
            {activeTab === 'home' && (
              <span className="mt-0.5 w-5 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-violet-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-2xl transition-colors relative ${
              activeTab === 'explore'
                ? 'text-blue-600 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Compass className="w-5 h-5" />
            <span className="text-[9.5px] mt-0.5 font-semibold whitespace-nowrap">Explore</span>
            {activeTab === 'explore' && (
              <span className="mt-0.5 w-5 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-violet-500" />
            )}
          </button>

          <button
            type="button"
            onClick={openCreateHub}
            className="flex flex-col items-center justify-center text-white -mt-5"
            aria-label="Create post or upload"
          >
            <div className="w-13 h-13 rounded-full neon-cta ring-4 ring-[#F4F7FF] dark:ring-[#040713] shadow-[0_0_24px_rgba(56,189,248,0.55)] flex items-center justify-center active:scale-95 transition-transform">
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reels')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-2xl transition-colors relative ${
              activeTab === 'reels'
                ? 'text-blue-600 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Clapperboard className="w-5 h-5" />
            <span className="text-[9.5px] mt-0.5 font-semibold whitespace-nowrap">Reels</span>
            {activeTab === 'reels' && (
              <span className="mt-0.5 w-5 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-violet-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('messages')}
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-2xl transition-colors relative ${
              activeTab === 'messages'
                ? 'text-blue-600 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5" />
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-[9px] font-mono font-bold text-white flex items-center justify-center ring-2 ring-[#F4F7FF] dark:ring-[#040713]">
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                </span>
              )}
            </div>
            <span className="text-[9.5px] mt-0.5 font-semibold whitespace-nowrap">Chat</span>
            {activeTab === 'messages' && (
              <span className="mt-0.5 w-5 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-violet-500" />
            )}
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
            className={`min-h-[44px] flex flex-col items-center justify-center py-1 rounded-2xl transition-colors relative ${
              activeTab === 'profile' && isViewingOwnProfile
                ? 'text-blue-600 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[9.5px] mt-0.5 font-semibold whitespace-nowrap">Profile</span>
            {activeTab === 'profile' && isViewingOwnProfile && (
              <span className="mt-0.5 w-5 h-0.5 rounded-full bg-gradient-to-r from-sky-400 to-violet-500" />
            )}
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

      {shareTargetModalState && (
        <ShareTargetModal
          title={shareTargetModalState.title}
          subtitle={shareTargetModalState.subtitle}
          sharedRef={shareTargetModalState.sharedRef}
          shareUrl={shareTargetModalState.shareUrl}
          currentUid={uid}
          profiles={allProfiles}
          conversations={conversations}
          blockedUids={blockedUids}
          onSendToUser={async (targetUid, note) => {
            if (!requireSignedInProfile()) return;
            const convId = await ensureConversationExists(targetUid);
            if (!convId) return;
            await handleSendRichMessage({
              conversationId: convId,
              type: shareTargetModalState.sharedRef.kind === 'reel' ? 'reel' : 'post',
              text: note,
              sharedRef: shareTargetModalState.sharedRef,
            });
            shareTargetModalState.onSharedCount?.();
            showToast('Shared via Magic Blue Messenger');
          }}
          onCopyLink={() => {
            void copyToClipboard(shareTargetModalState.shareUrl).then(() => {
              shareTargetModalState.onSharedCount?.();
              showToast('Link copied to clipboard');
            });
          }}
          onClose={() => setShareTargetModalState(null)}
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
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bobble-surface border-blue-400/50 dark:border-sky-400/40 text-slate-900 dark:text-white text-xs sm:text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
