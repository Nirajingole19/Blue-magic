import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  Heart,
  MessageCircle,
  Music,
  Pause,
  Play,
  Plus,
  Repeat2,
  Send,
  Trash2,
  Video as VideoIcon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CinemaVideo, CinephileProfile } from '../types/cinema';
import { loadLocalVideoObjectUrl } from '../utils/videoStorage';
import { Avatar, ReviewTextWithTags } from './CinemaPrimitives';

function formatCount(n: number): string {
  if (n >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return n.toLocaleString();
}

interface ReelSlideProps {
  video: CinemaVideo;
  index: number;
  isActive: boolean;
  author: CinephileProfile;
  currentUid: string | null;
  isFollowing: boolean;
  isLiked: boolean;
  isSaved: boolean;
  isReposted: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onToggleFollow: (targetUid: string) => void;
  onToggleLike: (video: CinemaVideo) => void;
  onToggleSave: (video: CinemaVideo) => void;
  onToggleRepost: (video: CinemaVideo) => void;
  onOpenComments: (videoId: string) => void;
  onShare: (video: CinemaVideo) => void;
  onOpenProfile: (uid: string) => void;
  onTagClick: (tag: string) => void;
  onDeleteVideo: (video: CinemaVideo) => void;
  onScrollUp: () => void;
  canScrollUp: boolean;
  registerNode: (index: number, node: HTMLDivElement | null) => void;
}

function ReelSlide({
  video,
  index,
  isActive,
  author,
  currentUid,
  isFollowing,
  isLiked,
  isSaved,
  isReposted,
  isMuted,
  onToggleMute,
  onToggleFollow,
  onToggleLike,
  onToggleSave,
  onToggleRepost,
  onOpenComments,
  onShare,
  onOpenProfile,
  onTagClick,
  onDeleteVideo,
  onScrollUp,
  canScrollUp,
  registerNode,
}: ReelSlideProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [resolvedSrc, setResolvedSrc] = useState<string>(video.videoUrl || '');
  const [blobMissing, setBlobMissing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);

  const isOwn = currentUid !== null && currentUid === video.authorUid;
  const hasRealVideo = Boolean(resolvedSrc) && !blobMissing;

  // Resolve local IndexedDB blob URL if this is an uploaded local file
  useEffect(() => {
    let cancelled = false;
    let createdObjectUrl: string | null = null;

    if (video.videoUrl) {
      setResolvedSrc(video.videoUrl);
      setBlobMissing(false);
      return;
    }

    if (video.hasLocalBlob) {
      void loadLocalVideoObjectUrl(video.id).then((url) => {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        if (url) {
          createdObjectUrl = url;
          setResolvedSrc(url);
          setBlobMissing(false);
        } else {
          setBlobMissing(true);
        }
      });
    }

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [video.id, video.videoUrl, video.hasLocalBlob]);

  // Auto-play / pause HTML5 video when snapped into view
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !hasRealVideo) return;
    el.muted = isMuted;
    if (isActive && isPlaying) {
      void el.play().catch(() => {
        // Browser autoplay policy fallback
      });
    } else {
      el.pause();
    }
  }, [isActive, isPlaying, isMuted, hasRealVideo]);

  // Simulated 35mm showcase reel progress when displaying curated cinema motion frames
  useEffect(() => {
    if (hasRealVideo || !isActive || !isPlaying) return;
    const total = Math.max(10, video.durationSec || 36);
    const interval = setInterval(() => {
      setProgress((prev) => {
        const step = (0.25 / total) * 100;
        return prev + step >= 100 ? 0 : prev + step;
      });
    }, 250);
    return () => clearInterval(interval);
  }, [hasRealVideo, isActive, isPlaying, video.durationSec]);

  const togglePlay = () => {
    setIsPlaying((prev) => !prev);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setProgress(val);
    if (hasRealVideo && videoRef.current && videoRef.current.duration) {
      videoRef.current.currentTime = (val / 100) * videoRef.current.duration;
    }
  };

  const repostCount = (video.likesCount > 0 ? Math.max(1, Math.floor(video.likesCount * 0.42)) : 0) + (isReposted ? 1 : 0);
  const saveCount = (video.likesCount > 0 ? Math.max(2, Math.floor(video.likesCount * 1.35)) : 0) + (isSaved ? 1 : 0);

  return (
    <div
      ref={(node) => registerNode(index, node)}
      data-reel-index={index}
      className="snap-start snap-always relative w-full h-full shrink-0 bg-black flex flex-col justify-end overflow-hidden select-none"
    >
      {/* Full-Canvas Video / Cinema Motion Backdrop */}
      <div
        onClick={togglePlay}
        className="absolute inset-0 cursor-pointer bg-black flex items-center justify-center overflow-hidden"
      >
        {hasRealVideo ? (
          <video
            ref={videoRef}
            src={resolvedSrc}
            loop
            playsInline
            muted={isMuted}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (el.duration) {
                setProgress((el.currentTime / el.duration) * 100);
              }
            }}
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <div className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#050914]">
            {video.posterUrl ? (
              <img
                src={video.posterUrl}
                alt={video.title}
                className={`w-full max-h-[68%] object-cover sm:object-contain ${
                  isActive && isPlaying ? 'animate-reel-pan' : ''
                }`}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#111C38] via-[#0B1224] to-[#050914] flex items-center justify-center">
                <VideoIcon className="w-16 h-16 text-sky-400/30" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/75 pointer-events-none" />
            {blobMissing && (
              <div className="absolute top-20 left-4 right-16 bg-[#0B1224]/90 border border-[#1C2B4F] rounded-xl px-3 py-2 text-xs text-slate-300">
                Local clip stored on the uploader’s browser device.
              </div>
            )}
          </div>
        )}

        {/* Center Sound + Play Overlay (matching screenshot center stack) */}
        <div
          className={`relative z-10 flex flex-col items-center gap-3 transition-opacity duration-200 ${
            !isPlaying ? 'opacity-100' : 'opacity-0 hover:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleMute();
            }}
            className="w-10 h-10 rounded-full bg-black/65 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/85 transition-colors"
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-white" />
            ) : (
              <Volume2 className="w-4 h-4 text-sky-400" />
            )}
          </button>

          <div className="w-16 h-16 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center shadow-2xl">
            {isPlaying ? (
              <Pause className="w-7 h-7 text-white fill-white" />
            ) : (
              <Play className="w-7 h-7 text-white fill-white ml-0.5" />
            )}
          </div>
        </div>
      </div>

      {/* Bottom Overlay: Left Author/Film Info + Right Vertical Action Icons */}
      <div className="relative z-10 px-4 pb-3 pt-16 bg-gradient-to-t from-black/95 via-black/55 to-transparent flex items-end justify-between gap-3 pointer-events-none">
        {/* Bottom-Left Metadata Stack */}
        <div className="min-w-0 flex-1 space-y-2.5 pb-1 pointer-events-auto">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Avatar
              user={author}
              size="sm"
              onClick={() => onOpenProfile(author.uid)}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => onOpenProfile(author.uid)}
                  className="text-sm font-semibold text-white hover:text-sky-400 transition-colors truncate"
                >
                  {author.username}
                </button>
                {author.verified && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-300 flex items-center gap-1.5 truncate mt-0.5">
                <Music className="w-3 h-3 text-sky-400 shrink-0" />
                <span className="truncate">
                  {video.filmTitle}
                  {video.director ? ` · ${video.director}` : ''}
                </span>
              </p>
            </div>

            {!isOwn && (
              <button
                type="button"
                onClick={() => onToggleFollow(author.uid)}
                className={`bobble-btn px-3.5 py-1.5 text-xs font-semibold border transition-all shrink-0 ${
                  isFollowing
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'neon-cta border-transparent text-white'
                }`}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </button>
            )}
          </div>

          {/* Title & Caption */}
          <div
            onClick={() => setCaptionExpanded((prev) => !prev)}
            className="cursor-pointer space-y-0.5"
          >
            <p className="text-xs font-semibold text-sky-300 line-clamp-1">
              {video.title}
            </p>
            <div className={captionExpanded ? 'text-sm' : 'text-sm line-clamp-2'}>
              <ReviewTextWithTags text={video.caption} onTagClick={onTagClick} />
            </div>
          </div>
        </div>

        {/* Bottom-Right Vertical Action Bar */}
        <div className="flex flex-col items-center gap-3.5 shrink-0 pb-1 pointer-events-auto">
          {/* Like */}
          <button
            type="button"
            onClick={() => onToggleLike(video)}
            className="flex flex-col items-center gap-0.5 group"
            aria-label="Like reel"
          >
            <Heart
              className={`w-7 h-7 transition-transform active:scale-90 ${
                isLiked
                  ? 'fill-sky-400 text-sky-400'
                  : 'text-white group-hover:text-sky-300'
              }`}
            />
            <span className="text-[11px] font-medium text-white tabular-nums">
              {video.likesCount > 0 ? formatCount(video.likesCount) : 'Likes'}
            </span>
          </button>

          {/* Comment */}
          <button
            type="button"
            onClick={() => onOpenComments(video.id)}
            className="flex flex-col items-center gap-0.5 group"
            aria-label="Open reel comments"
          >
            <MessageCircle className="w-7 h-7 text-white group-hover:text-sky-300 transition-transform active:scale-90" />
            <span className="text-[11px] font-medium text-white tabular-nums">
              {formatCount(video.commentsCount)}
            </span>
          </button>

          {/* Repost */}
          <button
            type="button"
            onClick={() => onToggleRepost(video)}
            className="flex flex-col items-center gap-0.5 group"
            aria-label="Repost reel"
          >
            <Repeat2
              className={`w-7 h-7 transition-transform active:scale-90 ${
                isReposted ? 'text-sky-400' : 'text-white group-hover:text-sky-300'
              }`}
            />
            <span className="text-[11px] font-medium text-white tabular-nums">
              {formatCount(repostCount)}
            </span>
          </button>

          {/* Share */}
          <button
            type="button"
            onClick={() => onShare(video)}
            className="flex flex-col items-center gap-0.5 group"
            aria-label="Share reel"
          >
            <Send className="w-6 h-6 text-white group-hover:text-sky-300 transition-transform active:scale-90" />
          </button>

          {/* Bookmark / Save */}
          <button
            type="button"
            onClick={() => onToggleSave(video)}
            className="flex flex-col items-center gap-0.5 group"
            aria-label="Save reel"
          >
            <Bookmark
              className={`w-7 h-7 transition-transform active:scale-90 ${
                isSaved
                  ? 'fill-sky-400 text-sky-400'
                  : 'text-white group-hover:text-sky-300'
              }`}
            />
            <span className="text-[11px] font-medium text-white tabular-nums">
              {formatCount(saveCount)}
            </span>
          </button>

          {/* Scroll Up / Delete */}
          {canScrollUp && (
            <button
              type="button"
              onClick={onScrollUp}
              title="Scroll up to previous reel"
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-blue-600/80 border border-white/20 flex items-center justify-center text-white transition-colors"
              aria-label="Scroll up to previous video"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
          )}

          {isOwn && (
            <button
              type="button"
              onClick={() => onDeleteVideo(video)}
              title="Delete reel"
              className="w-9 h-9 rounded-full bg-black/60 hover:bg-blue-600/40 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white transition-colors"
              aria-label="Delete video reel"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom Edge Scrubber */}
      <div className="relative z-20 w-full px-0 pb-0.5 bg-black">
        <input
          type="range"
          min={0}
          max={100}
          step={0.5}
          value={progress}
          onChange={handleSeek}
          aria-label="Video playback progress"
          className="block w-full h-1 bg-white/20 appearance-none cursor-pointer accent-sky-400"
        />
      </div>
    </div>
  );
}

interface VideoReelFeedProps {
  videos: CinemaVideo[];
  profiles: Record<string, CinephileProfile>;
  currentUid: string | null;
  isFollowingUid: (uid: string) => boolean;
  isLikedVideo: (video: CinemaVideo) => boolean;
  onToggleFollow: (targetUid: string) => void;
  onToggleLike: (video: CinemaVideo) => void;
  onOpenComments: (videoId: string) => void;
  onShare: (video: CinemaVideo) => void;
  onOpenProfile: (uid: string) => void;
  onTagClick: (tag: string) => void;
  onDeleteVideo: (video: CinemaVideo) => void;
  onOpenUpload: () => void;
}

export function VideoReelFeed({
  videos,
  profiles,
  currentUid,
  isFollowingUid,
  isLikedVideo,
  onToggleFollow,
  onToggleLike,
  onOpenComments,
  onShare,
  onOpenProfile,
  onTagClick,
  onDeleteVideo,
  onOpenUpload,
}: VideoReelFeedProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const itemNodesRef = useRef<Record<number, HTMLDivElement | null>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(true);
  const [reelTab, setReelTab] = useState<'all' | 'friends'>('all');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [repostedIds, setRepostedIds] = useState<Record<string, boolean>>({});

  const visibleVideos = useMemo(() => {
    if (reelTab === 'friends') {
      const friendReels = videos.filter(
        (v) =>
          (currentUid !== null && v.authorUid === currentUid) ||
          isFollowingUid(v.authorUid)
      );
      return friendReels;
    }
    return videos;
  }, [videos, reelTab, currentUid, isFollowingUid]);

  const friendAvatars = useMemo(
    () =>
      Object.values(profiles)
        .filter((p) => p.uid !== currentUid)
        .slice(0, 3),
    [profiles, currentUid]
  );

  const registerNode = useCallback((index: number, node: HTMLDivElement | null) => {
    itemNodesRef.current[index] = node;
  }, []);

  // Reset active index when switching Reels / Friends filter
  useEffect(() => {
    setActiveIndex(0);
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [reelTab]);

  // Track which reel is snapped into view
  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-reel-index'));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        });
      },
      { root, threshold: 0.65 }
    );

    Object.values(itemNodesRef.current).forEach((node) => {
      if (node) observer.observe(node);
    });

    return () => observer.disconnect();
  }, [visibleVideos.length, reelTab]);

  const scrollToIndex = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(visibleVideos.length - 1, nextIndex));
      const targetNode = itemNodesRef.current[clamped];
      if (targetNode) {
        targetNode.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveIndex(clamped);
      }
    },
    [visibleVideos.length]
  );

  // Keyboard ArrowUp / ArrowDown support for scrolling up & down reels
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToIndex]);

  return (
    <div className="relative h-full w-full flex items-center justify-center gap-4 animate-page-enter">
      {/* Main Full-Height Reels Stage */}
      <div className="relative w-full max-w-[440px] h-full sm:rounded-[28px] overflow-hidden bg-black sm:border sm:border-indigo-200 dark:sm:border-sky-400/25 shadow-2xl shadow-blue-950/30 dark:shadow-blue-950/75">
        {/* Top Floating Header: +  |  Reels ▾  Friends (avatars) */}
        <div className="absolute top-0 inset-x-0 z-20 px-4 pt-3 pb-8 bg-gradient-to-b from-black/85 via-black/40 to-transparent flex items-center justify-between pointer-events-none">
          <button
            type="button"
            onClick={onOpenUpload}
            className="pointer-events-auto p-2 rounded-full text-white hover:bg-white/15 transition-colors"
            aria-label="Upload video reel"
            title="Upload Video"
          >
            <Plus className="w-6 h-6" />
          </button>

          <div className="pointer-events-auto flex items-center gap-5">
            <button
              type="button"
              onClick={() => setReelTab('all')}
              className={`flex items-center gap-1 text-base font-bold transition-colors ${
                reelTab === 'all' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Reels</span>
              <ChevronDown className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setReelTab('friends')}
              className={`flex items-center gap-2 text-base font-bold transition-colors ${
                reelTab === 'friends' ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Friends</span>
              <span className="flex -space-x-2">
                {friendAvatars.map((u) => (
                  <span
                    key={u.uid}
                    className={`w-5 h-5 rounded-full bg-gradient-to-br ${
                      u.avatarGradient || 'from-blue-600 to-purple-500'
                    } ring-1 ring-black text-[9px] font-bold text-white flex items-center justify-center`}
                  >
                    {u.displayName[0]}
                  </span>
                ))}
              </span>
            </button>
          </div>

          <div className="w-8" />
        </div>

        {/* Snap-Scrolling Vertical Reel List */}
        {visibleVideos.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-3 bg-white dark:bg-[#050914]">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500/15 to-purple-500/20 border border-indigo-200 dark:border-sky-400/25 flex items-center justify-center">
              <VideoIcon className="w-7 h-7 text-blue-600 dark:text-sky-400" />
            </div>
            <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              {reelTab === 'friends' ? 'No friend reels yet' : 'No video reels yet'}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-xs">
              {reelTab === 'friends'
                ? 'Follow fellow cinephiles or upload your own clip to populate Friends Reels.'
                : 'Upload your first clip or scene study to launch Magic Blue Reels.'}
            </p>
            <div className="flex gap-2 pt-1">
              {reelTab === 'friends' && (
                <button
                  type="button"
                  onClick={() => setReelTab('all')}
                  className="bobble-btn min-h-[40px] px-4 py-2 bg-indigo-50 dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/25 text-slate-800 dark:text-white text-xs font-semibold"
                >
                  View All Reels
                </button>
              )}
              <button
                type="button"
                onClick={onOpenUpload}
                className="bobble-btn neon-cta min-h-[40px] px-4 py-2 text-white text-xs font-semibold"
              >
                Upload Video
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={containerRef}
            className="h-full w-full overflow-y-auto snap-y snap-mandatory no-scrollbar scroll-smooth"
          >
            {visibleVideos.map((video, idx) => {
              const author = profiles[video.authorUid] || {
                uid: video.authorUid,
                displayName: 'Cinephile',
                username: 'member',
                bio: '',
                followersCount: 0,
                followingCount: 0,
                verified: false,
              };
              return (
                <ReelSlide
                  key={video.id}
                  video={video}
                  index={idx}
                  isActive={idx === activeIndex}
                  author={author}
                  currentUid={currentUid}
                  isFollowing={isFollowingUid(author.uid)}
                  isLiked={isLikedVideo(video)}
                  isSaved={Boolean(savedIds[video.id])}
                  isReposted={Boolean(repostedIds[video.id])}
                  isMuted={isMuted}
                  onToggleMute={() => setIsMuted((m) => !m)}
                  onToggleFollow={onToggleFollow}
                  onToggleLike={onToggleLike}
                  onToggleSave={(vid) =>
                    setSavedIds((prev) => ({ ...prev, [vid.id]: !prev[vid.id] }))
                  }
                  onToggleRepost={(vid) =>
                    setRepostedIds((prev) => ({ ...prev, [vid.id]: !prev[vid.id] }))
                  }
                  onOpenComments={onOpenComments}
                  onShare={onShare}
                  onOpenProfile={onOpenProfile}
                  onTagClick={onTagClick}
                  onDeleteVideo={onDeleteVideo}
                  onScrollUp={() => scrollToIndex(idx - 1)}
                  canScrollUp={idx > 0}
                  registerNode={registerNode}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Scroll Up / Scroll Down Side Controls */}
      {visibleVideos.length > 0 && (
        <div className="hidden sm:flex flex-col items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex - 1)}
            disabled={activeIndex === 0}
            title="Scroll up"
            className="bobble-surface bobble-btn w-11 h-11 rounded-full hover:border-blue-500 dark:hover:border-sky-400/60 disabled:opacity-30 text-slate-800 dark:text-white flex items-center justify-center shadow-lg"
            aria-label="Scroll up to previous video"
          >
            <ArrowUp className="w-5 h-5" />
          </button>

          <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            {activeIndex + 1}/{visibleVideos.length}
          </span>

          <button
            type="button"
            onClick={() => scrollToIndex(activeIndex + 1)}
            disabled={activeIndex >= visibleVideos.length - 1}
            title="Scroll down"
            className="bobble-surface bobble-btn w-11 h-11 rounded-full hover:border-blue-500 dark:hover:border-sky-400/60 disabled:opacity-30 text-slate-800 dark:text-white flex items-center justify-center shadow-lg"
            aria-label="Scroll down to next video"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
