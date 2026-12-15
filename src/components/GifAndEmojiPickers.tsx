import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Film,
  Forward,
  Link2,
  Loader2,
  MessageSquare,
  Search,
  Send,
  Sparkles,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import type {
  CinephileProfile,
  Conversation,
  GifItem,
  SharedContentRef,
} from '../types/cinema';
import { fetchGifs } from '../utils/chatMedia';
import { Avatar } from './CinemaPrimitives';

const EMOJI_CATEGORIES: { label: string; emojis: string[] }[] = [
  {
    label: 'Reactions',
    emojis: [
      '😀', '😂', '🥹', '😍', '🤩', '😎', '🥳', '🤯',
      '😮', '😢', '😭', '😤', '🤔', '🤫', '🫠', '❤️',
      '💙', '💜', '🔥', '✨', '💯', '👏', '🙌', '👍',
    ],
  },
  {
    label: 'Cinema',
    emojis: [
      '🎬', '🎥', '🎞️', '📽️', '🍿', '🎭', '⭐', '🌟',
      '🎧', '🎵', '🏆', '📸', '🌆', '🌌', '⚡', '💎',
    ],
  },
  {
    label: 'Gestures',
    emojis: [
      '👋', '🤝', '✌️', '🤞', '🫶', '🙏', '💪', '👀',
      '🫡', '🎉', '🚀', '💬', '📍', '🔔', '✅', '💫',
    ],
  },
];

export const QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🔥'];

export function EmojiPickerPopover({
  onSelect,
  onClose,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  const [catIndex, setCatIndex] = useState(0);

  return (
    <div className="bobble-surface w-72 sm:w-80 p-3 shadow-2xl border border-indigo-200 dark:border-sky-400/30 animate-page-enter z-40">
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-indigo-100 dark:border-sky-400/15">
        <div className="flex items-center gap-1">
          {EMOJI_CATEGORIES.map((cat, idx) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => setCatIndex(idx)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                catIndex === idx
                  ? 'neon-cta text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-indigo-100/70 dark:hover:bg-[#111C38]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
          aria-label="Close emoji picker"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-8 gap-1 max-h-48 overflow-y-auto">
        {EMOJI_CATEGORIES[catIndex].emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onSelect(emoji)}
            className="h-8 w-8 rounded-lg text-lg flex items-center justify-center hover:bg-indigo-100 dark:hover:bg-[#132048] active:scale-90 transition-transform"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

export function GifPickerPopover({
  onSelectGif,
  onClose,
}: {
  onSelectGif: (gif: GifItem) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [configMsg, setConfigMsg] = useState('');
  const [error, setError] = useState('');
  const [directGifUrl, setDirectGifUrl] = useState('');

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchGifs(query, 18);
        if (!active) return;
        setConfigured(res.configured);
        setConfigMsg(res.message || '');
        setGifs(res.gifs);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Could not load GIFs.');
      } finally {
        if (active) setLoading(false);
      }
    }, query ? 320 : 0);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const handleDirectGif = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = directGifUrl.trim();
    if (!trimmed.startsWith('https://')) {
      setError('Enter a valid https:// GIF URL.');
      return;
    }
    onSelectGif({
      id: `url_${Date.now()}`,
      title: 'GIF',
      previewUrl: trimmed,
      url: trimmed,
      width: 320,
      height: 240,
    });
  };

  return (
    <div className="bobble-surface w-80 sm:w-96 p-3 shadow-2xl border border-indigo-200 dark:border-sky-400/30 animate-page-enter z-40">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5">
          <span className="px-2 py-0.5 rounded-md neon-cta text-white text-[10px] font-bold tracking-wider uppercase">
            GIF
          </span>
          <span className="text-xs font-semibold text-slate-800 dark:text-white">
            {query.trim() ? 'Search GIFs' : 'Trending GIFs'}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
          aria-label="Close GIF picker"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="relative mb-2.5">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search reactions, cinema, vibes..."
          className="w-full bg-indigo-50/70 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
        />
      </div>

      {loading ? (
        <div className="h-52 flex items-center justify-center text-xs text-slate-500 gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500 dark:text-sky-400" />
          Loading GIFs...
        </div>
      ) : !configured ? (
        <div className="p-3 rounded-xl bg-indigo-50/80 dark:bg-[#050914]/90 border border-indigo-200 dark:border-sky-400/20 space-y-2.5">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {configMsg || 'Live GIF search requires GIPHY_API_KEY or TENOR_API_KEY in Settings > Secrets.'}
          </p>
          <form onSubmit={handleDirectGif} className="space-y-2">
            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              Or paste a direct GIF URL
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  value={directGifUrl}
                  onChange={(e) => setDirectGifUrl(e.target.value)}
                  placeholder="https://media.giphy.com/..."
                  className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/25 rounded-lg pl-7 pr-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="bobble-btn neon-cta px-3 py-1.5 text-white text-xs font-semibold shrink-0"
              >
                Use
              </button>
            </div>
          </form>
        </div>
      ) : error ? (
        <div className="h-44 flex items-center justify-center text-center text-xs text-rose-500 dark:text-rose-400 px-3">
          {error}
        </div>
      ) : gifs.length === 0 ? (
        <div className="h-44 flex items-center justify-center text-center text-xs text-slate-500">
          No GIFs found for &quot;{query}&quot;.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
          {gifs.map((gif) => (
            <button
              key={gif.id}
              type="button"
              onClick={() => onSelectGif(gif)}
              className="relative aspect-square rounded-xl overflow-hidden bg-slate-900 border border-indigo-200/70 dark:border-sky-400/20 hover:border-blue-500 dark:hover:border-sky-400 group focus:outline-none"
              title={gif.title}
            >
              <img
                src={gif.previewUrl}
                alt={gif.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ShareTargetModal({
  title,
  subtitle,
  sharedRef,
  forwardPreview,
  shareUrl,
  currentUid,
  profiles,
  conversations,
  blockedUids,
  onSendToUser,
  onCopyLink,
  onClose,
}: {
  title: string;
  subtitle?: string;
  sharedRef?: SharedContentRef;
  forwardPreview?: string;
  shareUrl?: string;
  currentUid: string | null;
  profiles: Record<string, CinephileProfile>;
  conversations: Conversation[];
  blockedUids: Record<string, boolean>;
  onSendToUser: (targetUid: string, note: string) => Promise<void>;
  onCopyLink?: () => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [note, setNote] = useState('');
  const [sendingUid, setSendingUid] = useState<string | null>(null);
  const [sentUids, setSentUids] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);

  const targets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const recentPeerOrder = new Map<string, number>();
    conversations.forEach((c, idx) => {
      const peer = c.participants.find((p) => p !== currentUid);
      if (peer) recentPeerOrder.set(peer, idx);
    });

    return Object.values(profiles)
      .filter((p) => p.uid !== currentUid && !p.isEditorial && !blockedUids[p.uid])
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aRank = recentPeerOrder.get(a.uid) ?? 9999;
        const bRank = recentPeerOrder.get(b.uid) ?? 9999;
        if (aRank !== bRank) return aRank - bRank;
        return b.followersCount - a.followersCount;
      });
  }, [profiles, conversations, currentUid, blockedUids, search]);

  const handleSend = async (targetUid: string) => {
    if (sendingUid || sentUids[targetUid]) return;
    setSendingUid(targetUid);
    try {
      await onSendToUser(targetUid, note.trim());
      setSentUids((prev) => ({ ...prev, [targetUid]: true }));
    } finally {
      setSendingUid(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-md p-0 sm:p-4 animate-page-enter"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bobble-surface rounded-t-3xl sm:rounded-[28px] max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-200 dark:border-sky-400/20">
          <div className="flex items-center gap-2.5 min-w-0">
            {forwardPreview ? (
              <Forward className="w-5 h-5 text-blue-600 dark:text-sky-400 shrink-0" />
            ) : (
              <MessageSquare className="w-5 h-5 text-blue-600 dark:text-sky-400 shrink-0" />
            )}
            <div className="min-w-0">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
                {title}
              </h3>
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close share dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shared Card Preview */}
        {sharedRef && (
          <div className="px-5 py-3 bg-indigo-50/70 dark:bg-[#050914]/70 border-b border-indigo-200 dark:border-sky-400/15 flex items-center gap-3">
            {sharedRef.mediaUrl ? (
              <img
                src={sharedRef.mediaUrl}
                alt={sharedRef.title}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-xl object-cover shrink-0 border border-indigo-200 dark:border-sky-400/20"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center shrink-0">
                {sharedRef.kind === 'reel' ? (
                  <VideoIcon className="w-5 h-5 text-blue-500 dark:text-sky-400" />
                ) : sharedRef.kind === 'review' ? (
                  <Film className="w-5 h-5 text-blue-500 dark:text-sky-400" />
                ) : (
                  <Sparkles className="w-5 h-5 text-blue-500 dark:text-sky-400" />
                )}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {sharedRef.title}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                {sharedRef.authorName} · {sharedRef.subtitle}
              </p>
            </div>
          </div>
        )}

        {forwardPreview && !sharedRef && (
          <div className="px-5 py-3 bg-indigo-50/70 dark:bg-[#050914]/70 border-b border-indigo-200 dark:border-sky-400/15">
            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 italic">
              &ldquo;{forwardPreview}&rdquo;
            </p>
          </div>
        )}

        <div className="p-4 space-y-3 border-b border-indigo-100 dark:border-sky-400/15">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people to send to..."
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </div>

          {!forwardPreview && (
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={240}
              placeholder="Add an optional note..."
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {targets.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-8">
              No registered members available to message yet.
            </p>
          ) : (
            targets.map((person) => {
              const isSent = Boolean(sentUids[person.uid]);
              const isSending = sendingUid === person.uid;
              return (
                <div
                  key={person.uid}
                  className="bobble-subcard flex items-center justify-between gap-2.5 p-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar user={person} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {person.displayName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        @{person.username}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSent || isSending}
                    onClick={() => void handleSend(person.uid)}
                    className={`bobble-btn min-h-[36px] px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                      isSent
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-400/30'
                        : 'neon-cta text-white'
                    }`}
                  >
                    {isSending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isSent ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Sent
                      </>
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        Send
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {shareUrl && onCopyLink && (
          <div className="p-3.5 border-t border-indigo-200 dark:border-sky-400/20 flex items-center justify-between gap-2 bg-indigo-50/60 dark:bg-[#050914]/70">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
              {shareUrl}
            </span>
            <button
              type="button"
              onClick={() => {
                onCopyLink();
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="bobble-btn min-h-[36px] px-3 py-1.5 bg-white dark:bg-[#111C38] border border-indigo-200 dark:border-sky-400/25 text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
