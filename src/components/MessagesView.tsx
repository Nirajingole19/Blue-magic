import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckCircle2,
  Download,
  Edit3,
  Eraser,
  FileText,
  Film,
  Flag,
  Forward,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Mic,
  MoreVertical,
  Paperclip,
  Pause,
  Play,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import type {
  CinephileProfile,
  Conversation,
  DirectMessage,
  DirectMessageType,
  GifItem,
  MessageReaction,
  ReplyReference,
  SharedContentRef,
  UserPresence,
} from '../types/cinema';
import {
  formatBytes,
  formatDuration,
  formatLastSeen,
  requestBrowserNotificationPermission,
  uploadChatMedia,
  validateChatAttachment,
} from '../utils/chatMedia';
import { Avatar } from './CinemaPrimitives';
import {
  EmojiPickerPopover,
  GifPickerPopover,
  QUICK_REACTIONS,
  ShareTargetModal,
} from './GifAndEmojiPickers';

interface PendingMediaDraft {
  type: 'image' | 'video' | 'gif' | 'audio' | 'file';
  file?: Blob;
  previewUrl: string;
  name: string;
  mimeType: string;
  size?: number;
  durationSec?: number;
}

interface MessagesViewProps {
  currentUid: string | null;
  profiles: Record<string, CinephileProfile>;
  presenceMap: Record<string, UserPresence>;
  conversations: Conversation[];
  activeConversationId: string | null;
  messages: DirectMessage[];
  reactions: MessageReaction[];
  blockedUids: Record<string, boolean>;
  conversationBlockedByPeer: boolean;
  onSelectConversation: (conversationId: string | null) => void;
  onStartConversation: (targetUid: string) => Promise<void> | void;
  onSendRichMessage: (payload: {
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
  }) => Promise<void>;
  onEditMessage: (conversationId: string, messageId: string, newText: string) => Promise<void>;
  onDeleteMessage: (conversationId: string, messageId: string, softDelete?: boolean) => Promise<void>;
  onToggleReaction: (conversationId: string, messageId: string, emoji: string) => Promise<void>;
  onTypingSignal: (conversationId: string, isTyping: boolean) => void;
  onToggleMute: (conversationId: string) => Promise<void>;
  onClearChat: (conversationId: string) => Promise<void>;
  onDeleteConversation: (conversationId: string) => Promise<void>;
  onToggleBlockUser: (targetUid: string, conversationId?: string) => Promise<void>;
  onForwardMessageToUser: (targetUid: string, msg: DirectMessage) => Promise<void>;
  onReportUser: (targetProfile: CinephileProfile) => void;
  onOpenSharedContent: (shared: SharedContentRef) => void;
  onOpenProfile: (uid: string) => void;
  onRequestAuth: () => void;
}

function getDateDividerLabel(ms: number): string {
  const d = new Date(ms);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMsgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (startOfMsgDay === startOfToday) return 'Today';
  if (startOfMsgDay === startOfToday - 86400000) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function getLastMessagePreviewText(conv: Conversation): string {
  if (conv.lastMessage && conv.lastMessage.trim()) return conv.lastMessage;
  switch (conv.lastMessageType) {
    case 'image':
      return '📷 Photo';
    case 'video':
      return '🎥 Video';
    case 'gif':
      return 'GIF';
    case 'audio':
      return '🎤 Voice message';
    case 'file':
      return '📎 Attachment';
    case 'post':
      return 'Shared a post';
    case 'reel':
      return 'Shared a video reel';
    default:
      return 'Start chatting...';
  }
}

function VoiceMessagePlayer({
  src,
  durationSec,
  isMine,
}: {
  src: string;
  durationSec?: number;
  isMine: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [actualDuration, setActualDuration] = useState(durationSec || 0);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
    } else {
      void audio.play().catch(() => setPlaying(false));
    }
  };

  return (
    <div
      className={`flex items-center gap-2.5 min-w-[200px] sm:min-w-[230px] rounded-xl px-2.5 py-2 ${
        isMine
          ? 'bg-white/15'
          : 'bg-indigo-50/90 dark:bg-[#132048]/80 border border-indigo-200/70 dark:border-sky-400/20'
      }`}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setActualDuration(Math.round(d));
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0) {
            setProgress((el.currentTime / el.duration) * 100);
          }
        }}
      />
      <button
        type="button"
        onClick={togglePlay}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 ${
          isMine
            ? 'bg-white text-blue-600'
            : 'neon-cta text-white'
        }`}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div
          className={`h-1.5 w-full rounded-full overflow-hidden ${
            isMine ? 'bg-white/25' : 'bg-indigo-200 dark:bg-[#050914]'
          }`}
        >
          <div
            className={`h-full rounded-full transition-all duration-150 ${
              isMine ? 'bg-white' : 'bg-gradient-to-r from-blue-500 to-violet-500'
            }`}
            style={{ width: `${Math.min(100, Math.max(4, progress))}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono opacity-80">
          <span>Voice note</span>
          <span>{formatDuration(actualDuration)}</span>
        </div>
      </div>
    </div>
  );
}

export function MessagesView({
  currentUid,
  profiles,
  presenceMap,
  conversations,
  activeConversationId,
  messages,
  reactions,
  blockedUids,
  conversationBlockedByPeer,
  onSelectConversation,
  onStartConversation,
  onSendRichMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onTypingSignal,
  onToggleMute,
  onClearChat,
  onDeleteConversation,
  onToggleBlockUser,
  onForwardMessageToUser,
  onReportUser,
  onOpenSharedContent,
  onOpenProfile,
  onRequestAuth,
}: MessagesViewProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [inboxSearch, setInboxSearch] = useState('');
  const [peopleSearch, setPeopleSearch] = useState('');

  // Composer tools & overlays
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<PendingMediaDraft | null>(null);
  const [attachError, setAttachError] = useState('');

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingSecRef = useRef(0);

  // Message interactions
  const [replyingTo, setReplyingTo] = useState<DirectMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<DirectMessage | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<DirectMessage | null>(null);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; title: string } | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Thread header tools & confirmation dialogs
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = useState('');
  const [showChatMenu, setShowChatMenu] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<
    null | { kind: 'clear' | 'delete' | 'block'; title: string; body: string; cta: string }
  >(null);

  // Browser notification permission indicator
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // Live clock tick (5s) for typing expiration display
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(id);
  }, []);

  const endRef = useRef<HTMLDivElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const lastTypingSentRef = useRef<number>(0);

  // Clean up object URLs on media replacement/unmount
  useEffect(() => {
    return () => {
      if (pendingMedia?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(pendingMedia.previewUrl);
      }
    };
  }, [pendingMedia]);

  // Reset per-thread transient UI when switching conversations
  useEffect(() => {
    setReplyingTo(null);
    setEditingMsg(null);
    setActiveActionMsgId(null);
    setShowChatMenu(false);
    setShowThreadSearch(false);
    setThreadSearchQuery('');
    setShowAttachMenu(false);
    setShowEmojiPicker(false);
    setShowGifPicker(false);
    setAttachError('');
  }, [activeConversationId]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  const otherParticipantUid = useMemo(() => {
    if (!activeConversation || !currentUid) return null;
    return (
      activeConversation.participants.find((p) => p !== currentUid) ||
      activeConversation.participants[0] ||
      null
    );
  }, [activeConversation, currentUid]);

  const otherProfile: CinephileProfile | null = otherParticipantUid
    ? profiles[otherParticipantUid] || {
        uid: otherParticipantUid,
        displayName: 'Cinephile',
        username: 'member',
        bio: '',
        followersCount: 0,
        followingCount: 0,
        verified: false,
      }
    : null;

  const isPeerBlockedByMe = otherParticipantUid ? Boolean(blockedUids[otherParticipantUid]) : false;
  const isChatBlocked = isPeerBlockedByMe || conversationBlockedByPeer;

  const getMyClearedAtMs = (conv: Conversation): number => {
    if (!currentUid) return 0;
    return conv.participants[0] === currentUid ? conv.clearedAtMsP0 : conv.clearedAtMsP1;
  };

  const getMyUnreadCount = (conv: Conversation): number => {
    if (!currentUid) return 0;
    return conv.participants[0] === currentUid ? conv.unreadP0 : conv.unreadP1;
  };

  const isPeerTypingInConv = (conv: Conversation): boolean => {
    if (!currentUid) return false;
    const untilMs = conv.participants[0] === currentUid ? conv.typingP1UntilMs : conv.typingP0UntilMs;
    return untilMs > nowMs;
  };

  const isConvMuted = (conv: Conversation): boolean => {
    if (!currentUid) return false;
    return conv.mutedBy.includes(currentUid);
  };

  const visibleConversations = useMemo(() => {
    if (!currentUid) return [];
    const q = inboxSearch.trim().toLowerCase();
    return conversations
      .filter((c) => !c.hiddenBy.includes(currentUid))
      .filter((c) => {
        if (!q) return true;
        const peerUid = c.participants.find((p) => p !== currentUid) || '';
        const peer = profiles[peerUid];
        return (
          (peer?.displayName || '').toLowerCase().includes(q) ||
          (peer?.username || '').toLowerCase().includes(q) ||
          (c.lastMessage || '').toLowerCase().includes(q)
        );
      });
  }, [conversations, currentUid, inboxSearch, profiles]);

  const totalUnreadChats = useMemo(
    () =>
      visibleConversations.reduce(
        (sum, c) => sum + (isConvMuted(c) ? 0 : getMyUnreadCount(c)),
        0
      ),
    [visibleConversations, currentUid]
  );

  const visibleMessages = useMemo(() => {
    if (!activeConversation) return messages;
    const clearedCutoff = getMyClearedAtMs(activeConversation);
    const q = threadSearchQuery.trim().toLowerCase();
    return messages
      .filter((m) => m.createdAtMs > clearedCutoff)
      .filter((m) => {
        if (!q) return true;
        return (
          m.text.toLowerCase().includes(q) ||
          (m.mediaName || '').toLowerCase().includes(q) ||
          (m.sharedRef?.title || '').toLowerCase().includes(q)
        );
      });
  }, [messages, activeConversation, threadSearchQuery, currentUid]);

  // Group reactions by messageId -> emoji -> list of uids
  const reactionsByMessage = useMemo(() => {
    const map: Record<string, Record<string, string[]>> = {};
    reactions.forEach((r) => {
      if (!map[r.messageId]) map[r.messageId] = {};
      if (!map[r.messageId][r.emoji]) map[r.messageId][r.emoji] = [];
      map[r.messageId][r.emoji].push(r.uid);
    });
    return map;
  }, [reactions]);

  useEffect(() => {
    if (!threadSearchQuery.trim()) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visibleMessages.length, activeConversationId, threadSearchQuery]);

  const availablePeople = useMemo(() => {
    const q = (peopleSearch || inboxSearch).trim().toLowerCase();
    return Object.values(profiles)
      .filter((p) => p.uid !== currentUid && !p.isEditorial && !blockedUids[p.uid])
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q)
        );
      });
  }, [profiles, currentUid, peopleSearch, inboxSearch, blockedUids]);

  if (!currentUid) {
    return (
      <div className="bobble-surface p-8 text-center space-y-4 animate-page-enter">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500/20 to-purple-500/25 border border-indigo-200 dark:border-sky-400/30 flex items-center justify-center mx-auto shadow-lg shadow-blue-900/20">
          <MessageSquare className="w-7 h-7 text-blue-600 dark:text-sky-400" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Magic Blue Messenger
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Sign in with Google to chat in real time with photos, videos, GIFs, voice messages, reactions, and shared reels.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestAuth}
          className="bobble-btn neon-cta min-h-[44px] px-6 py-2.5 text-white text-sm font-semibold"
        >
          Sign In to Message
        </button>
      </div>
    );
  }

  const handleDraftChange = (val: string) => {
    setDraft(val);
    if (!activeConversationId || isChatBlocked || editingMsg) return;
    const now = Date.now();
    if (val.trim()) {
      if (now - lastTypingSentRef.current > 2200) {
        lastTypingSentRef.current = now;
        onTypingSignal(activeConversationId, true);
      }
    } else if (lastTypingSentRef.current > 0) {
      lastTypingSentRef.current = 0;
      onTypingSignal(activeConversationId, false);
    }
  };

  const handlePickedFile = (
    file: File | undefined,
    kind: 'image' | 'video' | 'file'
  ) => {
    setAttachError('');
    setShowAttachMenu(false);
    if (!file) return;
    const err = validateChatAttachment(file, kind, file.name);
    if (err) {
      setAttachError(err);
      return;
    }
    if (pendingMedia?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingMedia.previewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    setPendingMedia({
      type: kind,
      file,
      previewUrl,
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
    });
  };

  const handleSelectGif = (gif: GifItem) => {
    setAttachError('');
    setShowGifPicker(false);
    setShowAttachMenu(false);
    if (pendingMedia?.previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(pendingMedia.previewUrl);
    }
    setPendingMedia({
      type: 'gif',
      previewUrl: gif.url,
      name: gif.title || 'GIF',
      mimeType: 'image/gif',
    });
  };

  const startVoiceRecording = async () => {
    setAttachError('');
    setShowAttachMenu(false);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setAttachError('Microphone recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      recordingSecRef.current = 0;
      setRecordingSec(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordingChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordingTimerRef.current) {
          window.clearInterval(recordingTimerRef.current);
          recordingTimerRef.current = null;
        }
        setIsRecording(false);
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 256) return;
        const err = validateChatAttachment(blob, 'audio', 'voice-message.webm');
        if (err) {
          setAttachError(err);
          return;
        }
        const previewUrl = URL.createObjectURL(blob);
        setPendingMedia({
          type: 'audio',
          file: blob,
          previewUrl,
          name: `Voice message (${formatDuration(recordingSecRef.current)})`,
          mimeType: blob.type || 'audio/webm',
          size: blob.size,
          durationSec: Math.max(1, recordingSecRef.current),
        });
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      recordingTimerRef.current = window.setInterval(() => {
        recordingSecRef.current += 1;
        setRecordingSec(recordingSecRef.current);
        if (recordingSecRef.current >= 180) {
          recorder.stop();
        }
      }, 1000);
    } catch {
      setAttachError('Microphone permission denied. Allow mic access to send voice notes.');
      setIsRecording(false);
    }
  };

  const stopVoiceRecording = (cancel = false) => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (cancel) {
      recordingChunksRef.current = [];
    }
    if (rec.state !== 'inactive') {
      rec.stop();
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversationId || sending || isChatBlocked) return;

    const cleanDraft = draft.trim();

    // Edit existing text message mode
    if (editingMsg) {
      if (!cleanDraft) return;
      setSending(true);
      try {
        await onEditMessage(activeConversationId, editingMsg.id, cleanDraft);
        setEditingMsg(null);
        setDraft('');
      } catch (err) {
        setAttachError(err instanceof Error ? err.message : 'Unable to edit message.');
      } finally {
        setSending(false);
      }
      return;
    }

    if (!cleanDraft && !pendingMedia) return;

    setSending(true);
    setAttachError('');
    try {
      const replyRef: ReplyReference | undefined = replyingTo
        ? {
            messageId: replyingTo.id,
            senderUid: replyingTo.senderUid,
            preview: (
              replyingTo.text ||
              (replyingTo.type === 'image'
                ? '📷 Photo'
                : replyingTo.type === 'video'
                  ? '🎥 Video'
                  : replyingTo.type === 'gif'
                    ? 'GIF'
                    : replyingTo.type === 'audio'
                      ? '🎤 Voice message'
                      : replyingTo.sharedRef?.title || replyingTo.mediaName || 'Attachment')
            ).slice(0, 160),
            type: replyingTo.type,
          }
        : undefined;

      if (pendingMedia) {
        if (pendingMedia.type === 'gif') {
          await onSendRichMessage({
            conversationId: activeConversationId,
            type: 'gif',
            text: cleanDraft,
            mediaUrl: pendingMedia.previewUrl,
            mediaName: pendingMedia.name,
            mediaMime: 'image/gif',
            replyTo: replyRef,
          });
        } else if (pendingMedia.file) {
          const uploaded = await uploadChatMedia(
            activeConversationId,
            pendingMedia.file,
            pendingMedia.name,
            pendingMedia.mimeType
          );
          await onSendRichMessage({
            conversationId: activeConversationId,
            type: pendingMedia.type,
            text: cleanDraft,
            mediaUrl: uploaded.url,
            mediaName: uploaded.name,
            mediaMime: uploaded.mimeType,
            mediaSize: uploaded.size,
            mediaDurationSec: pendingMedia.durationSec,
            replyTo: replyRef,
          });
        }
        if (pendingMedia.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(pendingMedia.previewUrl);
        }
        setPendingMedia(null);
      } else {
        await onSendRichMessage({
          conversationId: activeConversationId,
          type: 'text',
          text: cleanDraft,
          replyTo: replyRef,
        });
      }

      setDraft('');
      setReplyingTo(null);
      lastTypingSentRef.current = 0;
    } catch (err) {
      setAttachError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const jumpToMessage = (messageId: string) => {
    const el = messageRefs.current[messageId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === messageId ? null : cur));
    }, 1400);
  };

  const peerPresence = otherParticipantUid ? presenceMap[otherParticipantUid] : undefined;
  const peerIsOnline = Boolean(peerPresence?.online);
  const peerIsTyping = activeConversation ? isPeerTypingInConv(activeConversation) : false;

  return (
    <div className="bobble-surface overflow-hidden flex h-[calc(100dvh-150px)] md:h-[82vh] min-h-[500px] animate-page-enter relative">
      {/* ==================== CONVERSATION LIST PANE ==================== */}
      <div
        className={`w-full md:w-[340px] border-r border-indigo-200 dark:border-sky-400/20 flex flex-col bg-white/40 dark:bg-[#070D20]/60 ${
          activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-indigo-200 dark:border-sky-400/20 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                Messages
              </h1>
              {totalUnreadChats > 0 && (
                <span className="px-2 py-0.5 rounded-full neon-cta text-white text-[11px] font-mono font-bold tabular-nums">
                  {totalUnreadChats}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {notifPerm === 'default' && (
                <button
                  type="button"
                  onClick={async () => {
                    const granted = await requestBrowserNotificationPermission();
                    setNotifPerm(granted ? 'granted' : 'denied');
                  }}
                  title="Enable browser message alerts"
                  className="bobble-btn min-h-[36px] px-2.5 py-1.5 bg-indigo-50 dark:bg-[#111C38] border border-indigo-200 dark:border-sky-400/25 text-blue-600 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Alerts</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowNewPicker((v) => !v)}
                className="bobble-btn min-h-[36px] px-3 py-1.5 neon-cta text-white text-xs font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={inboxSearch}
              onChange={(e) => setInboxSearch(e.target.value)}
              placeholder="Search conversations or users..."
              className="w-full bg-white/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
            />
            {inboxSearch && (
              <button
                type="button"
                onClick={() => setInboxSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* New Conversation Picker */}
        {showNewPicker && (
          <div className="p-3 bg-indigo-50/85 dark:bg-[#050914]/95 border-b border-indigo-200 dark:border-sky-400/20 space-y-2.5 max-h-64 overflow-y-auto animate-page-enter">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                Start New Chat
              </span>
              <button
                type="button"
                onClick={() => setShowNewPicker(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                placeholder="Find registered member..."
                className="w-full bg-white dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-xl pl-8 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
            </div>
            {availablePeople.length === 0 ? (
              <p className="text-[11px] text-slate-500 py-2 text-center">
                No other registered members found yet.
              </p>
            ) : (
              <div className="space-y-1">
                {availablePeople.map((person) => {
                  const online = Boolean(presenceMap[person.uid]?.online);
                  return (
                    <button
                      key={person.uid}
                      type="button"
                      onClick={async () => {
                        await onStartConversation(person.uid);
                        setShowNewPicker(false);
                        setPeopleSearch('');
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-indigo-100/80 dark:hover:bg-[#111C38] transition-colors text-left"
                    >
                      <div className="relative shrink-0">
                        <Avatar user={person} size="xs" />
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#050914] ${
                            online ? 'bg-emerald-400' : 'bg-slate-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {person.displayName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          @{person.username}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto divide-y divide-indigo-100 dark:divide-sky-400/15">
          {visibleConversations.length === 0 ? (
            <div className="p-6 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-400/25 flex items-center justify-center mx-auto">
                <MessageSquare className="w-6 h-6 text-blue-500 dark:text-sky-400" />
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-white">
                {inboxSearch ? 'No matching chats' : 'No conversations yet'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-[230px] mx-auto">
                {inboxSearch
                  ? 'Try another name or click a user below to start a chat.'
                  : 'Click New above or visit a creator profile to send your first message.'}
              </p>
              {inboxSearch && availablePeople.length > 0 && (
                <div className="pt-2 space-y-1 text-left">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-sky-400 px-1">
                    People matching &ldquo;{inboxSearch}&rdquo;
                  </p>
                  {availablePeople.slice(0, 4).map((p) => (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => {
                        setInboxSearch('');
                        void onStartConversation(p.uid);
                      }}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-indigo-50 dark:hover:bg-[#111C38]"
                    >
                      <Avatar user={p} size="xs" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {p.displayName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 truncate">
                          @{p.username}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            visibleConversations.map((conv) => {
              const peerUid =
                conv.participants.find((p) => p !== currentUid) ||
                conv.participants[0];
              const peer = profiles[peerUid] || {
                uid: peerUid,
                displayName: 'Cinephile',
                username: 'member',
                bio: '',
                followersCount: 0,
                followingCount: 0,
                verified: false,
              };
              const isActive = conv.id === activeConversationId;
              const unread = getMyUnreadCount(conv);
              const muted = isConvMuted(conv);
              const online = Boolean(presenceMap[peerUid]?.online);
              const typing = isPeerTypingInConv(conv);

              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full flex items-center gap-3 p-3.5 text-left transition-colors ${
                    isActive
                      ? 'bg-gradient-to-r from-blue-500/15 via-indigo-500/10 to-purple-500/10 border-r-2 border-blue-500 dark:border-sky-400'
                      : 'hover:bg-indigo-50/75 dark:hover:bg-[#111C38]/70'
                  }`}
                >
                  <div className="relative shrink-0">
                    <Avatar user={peer} size="sm" />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#070D20] ${
                        online ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {peer.displayName}
                        </p>
                        {peer.verified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                        )}
                        {muted && (
                          <BellOff className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                        {conv.updatedAtLabel}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={`text-xs truncate ${
                          typing
                            ? 'text-blue-600 dark:text-sky-400 font-semibold italic'
                            : unread > 0
                              ? 'text-slate-900 dark:text-white font-semibold'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {typing ? (
                          'typing...'
                        ) : (
                          <>
                            {conv.lastSenderUid === currentUid ? 'You: ' : ''}
                            {getLastMessagePreviewText(conv)}
                          </>
                        )}
                      </p>
                      {unread > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full neon-cta text-white text-[10px] font-mono font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* ==================== CHAT THREAD PANE ==================== */}
      <div
        className={`flex-1 flex flex-col bg-indigo-50/40 dark:bg-[#050914]/65 relative ${
          !activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {activeConversation && otherProfile ? (
          <>
            {/* Thread Header */}
            <div className="px-3.5 sm:px-4 py-3 border-b border-indigo-200 dark:border-sky-400/20 flex items-center justify-between gap-2 bg-white/85 dark:bg-[#0B1224]/85 backdrop-blur-md z-20">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectConversation(null)}
                  className="md:hidden p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-[#111C38]"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="relative shrink-0">
                  <Avatar
                    user={otherProfile}
                    size="sm"
                    onClick={() => onOpenProfile(otherProfile.uid)}
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#0B1224] ${
                      peerIsOnline ? 'bg-emerald-400' : 'bg-slate-400 dark:bg-slate-600'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(otherProfile.uid)}
                      className="text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-sky-400 truncate"
                    >
                      {otherProfile.displayName}
                    </button>
                    {otherProfile.verified && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                    )}
                    {isConvMuted(activeConversation) && (
                      <BellOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] truncate">
                    {peerIsTyping ? (
                      <span className="text-blue-600 dark:text-sky-400 font-semibold">
                        typing...
                      </span>
                    ) : peerIsOnline ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        Online · @{otherProfile.username}
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400 font-mono">
                        {formatLastSeen(peerPresence?.lastSeenMs)} · @{otherProfile.username}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowThreadSearch((v) => !v);
                    setThreadSearchQuery('');
                  }}
                  className={`p-2 rounded-xl transition-colors ${
                    showThreadSearch
                      ? 'neon-cta text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-[#132048]'
                  }`}
                  aria-label="Search messages"
                  title="Search messages"
                >
                  <Search className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowChatMenu((v) => !v)}
                  className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-indigo-100 dark:hover:bg-[#132048]"
                  aria-label="Conversation options"
                  title="Chat options"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>

                {showChatMenu && (
                  <div className="absolute right-0 top-11 w-56 bobble-surface p-1.5 shadow-2xl border border-indigo-200 dark:border-sky-400/30 z-30 animate-page-enter space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        void onToggleMute(activeConversation.id);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
                    >
                      {isConvMuted(activeConversation) ? (
                        <>
                          <Bell className="w-4 h-4 text-sky-400" />
                          Unmute notifications
                        </>
                      ) : (
                        <>
                          <BellOff className="w-4 h-4 text-slate-400" />
                          Mute notifications
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        setConfirmDialog({
                          kind: 'clear',
                          title: 'Clear chat history?',
                          body: 'This clears existing messages from your view of this conversation.',
                          cta: 'Clear Chat',
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
                    >
                      <Eraser className="w-4 h-4 text-blue-500 dark:text-sky-400" />
                      Clear chat
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        setConfirmDialog({
                          kind: 'delete',
                          title: 'Delete conversation?',
                          body: 'This removes the conversation from your inbox until a new message is sent.',
                          cta: 'Delete Conversation',
                        });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete conversation
                    </button>

                    <div className="my-1 border-t border-indigo-100 dark:border-sky-400/15" />

                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        if (isPeerBlockedByMe) {
                          void onToggleBlockUser(otherProfile.uid, activeConversation.id);
                        } else {
                          setConfirmDialog({
                            kind: 'block',
                            title: `Block @${otherProfile.username}?`,
                            body: 'Blocked users cannot send you messages or notifications in this chat.',
                            cta: 'Block User',
                          });
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                    >
                      <Ban className="w-4 h-4" />
                      {isPeerBlockedByMe ? 'Unblock user' : 'Block user'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowChatMenu(false);
                        onReportUser(otherProfile);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
                    >
                      <Flag className="w-4 h-4 text-amber-500" />
                      Report user
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Inline Message Search Bar */}
            {showThreadSearch && (
              <div className="px-4 py-2 border-b border-indigo-200 dark:border-sky-400/15 bg-white/75 dark:bg-[#091022]/90 flex items-center gap-2 animate-page-enter">
                <Search className="w-4 h-4 text-blue-500 dark:text-sky-400 shrink-0" />
                <input
                  type="text"
                  value={threadSearchQuery}
                  onChange={(e) => setThreadSearchQuery(e.target.value)}
                  autoFocus
                  placeholder="Search inside this conversation..."
                  className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                />
                {threadSearchQuery && (
                  <span className="text-[11px] font-mono text-slate-500">
                    {visibleMessages.length} found
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowThreadSearch(false);
                    setThreadSearchQuery('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Message Feed */}
            <div
              className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3"
              onClick={() => {
                setShowChatMenu(false);
                setActiveActionMsgId(null);
              }}
            >
              {visibleMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center space-y-2 py-12">
                  <Avatar user={otherProfile} size="md" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {threadSearchQuery
                      ? `No messages matching "${threadSearchQuery}"`
                      : `Start chatting with ${otherProfile.displayName}`}
                  </p>
                  {!threadSearchQuery && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                      Send photos, videos, GIFs, voice notes, files, or share a Magic Blue post or reel.
                    </p>
                  )}
                </div>
              ) : (
                visibleMessages.map((msg, idx) => {
                  const isMine = msg.senderUid === currentUid;
                  const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                  const showDateDivider =
                    !prevMsg ||
                    getDateDividerLabel(prevMsg.createdAtMs) !==
                      getDateDividerLabel(msg.createdAtMs);

                  const msgReactions = reactionsByMessage[msg.id] || {};
                  const reactionEntries = Object.entries(msgReactions);
                  const isActionsOpen = activeActionMsgId === msg.id;
                  const isHighlighted = highlightedMsgId === msg.id;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateDivider && (
                        <div className="flex justify-center py-2">
                          <span className="px-3 py-1 rounded-full bg-white/85 dark:bg-[#0D1633]/90 border border-indigo-200 dark:border-sky-400/20 text-[10px] font-mono font-semibold text-slate-500 dark:text-slate-300">
                            {getDateDividerLabel(msg.createdAtMs)}
                          </span>
                        </div>
                      )}

                      <div
                        ref={(el) => {
                          messageRefs.current[msg.id] = el;
                        }}
                        className={`group flex flex-col animate-page-enter ${
                          isMine ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          className={`flex items-end gap-2 max-w-[88%] sm:max-w-[76%] ${
                            isMine ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          {!isMine && (
                            <Avatar
                              user={otherProfile}
                              size="xs"
                              onClick={() => onOpenProfile(otherProfile.uid)}
                            />
                          )}

                          <div
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!msg.deletedForAll) {
                                setActiveActionMsgId(isActionsOpen ? null : msg.id);
                              }
                            }}
                            className={`relative rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed cursor-pointer transition-all ${
                              isHighlighted ? 'ring-2 ring-sky-400 scale-[1.01]' : ''
                            } ${
                              msg.deletedForAll
                                ? 'bg-slate-200/70 dark:bg-[#0C152E]/60 border border-slate-300 dark:border-sky-400/15 text-slate-500 dark:text-slate-400 italic'
                                : isMine
                                  ? 'neon-cta text-white rounded-br-sm shadow-lg shadow-blue-900/20'
                                  : 'bg-white/95 dark:bg-[#0B142C]/90 border border-indigo-200 dark:border-sky-400/20 text-slate-800 dark:text-slate-100 rounded-bl-sm shadow-sm backdrop-blur-md'
                            }`}
                          >
                            {msg.deletedForAll ? (
                              <p className="text-xs">This message was deleted</p>
                            ) : (
                              <>
                                {msg.forwardedFromUid && (
                                  <p
                                    className={`text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1 mb-1 ${
                                      isMine ? 'text-sky-100/85' : 'text-blue-600 dark:text-sky-400'
                                    }`}
                                  >
                                    <Forward className="w-3 h-3" />
                                    Forwarded
                                  </p>
                                )}

                                {/* Quoted Reply */}
                                {msg.replyTo && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      jumpToMessage(msg.replyTo!.messageId);
                                    }}
                                    className={`w-full text-left mb-2 px-2.5 py-1.5 rounded-xl border-l-2 text-xs transition-opacity hover:opacity-90 ${
                                      isMine
                                        ? 'bg-black/20 border-sky-200 text-sky-50'
                                        : 'bg-indigo-50/90 dark:bg-[#050914]/75 border-blue-500 dark:border-sky-400 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    <p className="font-semibold text-[10px] opacity-85">
                                      {msg.replyTo.senderUid === currentUid
                                        ? 'You'
                                        : profiles[msg.replyTo.senderUid]?.displayName || 'Member'}
                                    </p>
                                    <p className="truncate opacity-90">{msg.replyTo.preview}</p>
                                  </button>
                                )}

                                {/* Media Payload */}
                                {(msg.type === 'image' || msg.type === 'gif') && msg.mediaUrl && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLightboxMedia({
                                        url: msg.mediaUrl!,
                                        title: msg.mediaName || (msg.type === 'gif' ? 'GIF' : 'Photo'),
                                      });
                                    }}
                                    className="block rounded-xl overflow-hidden mb-1.5 bg-black/20 focus:outline-none"
                                  >
                                    <img
                                      src={msg.mediaUrl}
                                      alt={msg.mediaName || 'Shared media'}
                                      loading="lazy"
                                      referrerPolicy="no-referrer"
                                      className="max-h-72 w-full object-cover rounded-xl hover:scale-[1.02] transition-transform"
                                    />
                                  </button>
                                )}

                                {msg.type === 'video' && msg.mediaUrl && (
                                  <video
                                    src={msg.mediaUrl}
                                    controls
                                    playsInline
                                    preload="metadata"
                                    onClick={(e) => e.stopPropagation()}
                                    className="max-h-72 w-full rounded-xl bg-black mb-1.5"
                                  />
                                )}

                                {msg.type === 'audio' && msg.mediaUrl && (
                                  <div className="mb-1" onClick={(e) => e.stopPropagation()}>
                                    <VoiceMessagePlayer
                                      src={msg.mediaUrl}
                                      durationSec={msg.mediaDurationSec}
                                      isMine={isMine}
                                    />
                                  </div>
                                )}

                                {msg.type === 'file' && msg.mediaUrl && (
                                  <a
                                    href={msg.mediaUrl}
                                    download={msg.mediaName || 'attachment'}
                                    onClick={(e) => e.stopPropagation()}
                                    className={`flex items-center gap-2.5 p-2.5 rounded-xl mb-1.5 transition-colors ${
                                      isMine
                                        ? 'bg-white/15 hover:bg-white/25 text-white'
                                        : 'bg-indigo-50 dark:bg-[#132048] hover:bg-indigo-100 dark:hover:bg-[#192A5E] text-slate-900 dark:text-white'
                                    }`}
                                  >
                                    <div className="w-9 h-9 rounded-lg bg-blue-500/20 flex items-center justify-center shrink-0">
                                      <FileText className="w-4 h-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold truncate">
                                        {msg.mediaName || 'Attachment'}
                                      </p>
                                      <p className="text-[10px] font-mono opacity-80">
                                        {formatBytes(msg.mediaSize)}
                                      </p>
                                    </div>
                                    <Download className="w-4 h-4 shrink-0" />
                                  </a>
                                )}

                                {/* Shared Post / Film Review / Video Reel */}
                                {msg.sharedRef && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onOpenSharedContent(msg.sharedRef!);
                                    }}
                                    className={`w-full text-left rounded-xl overflow-hidden border mb-1.5 transition-transform active:scale-[0.99] ${
                                      isMine
                                        ? 'bg-black/25 border-white/20 text-white'
                                        : 'bg-indigo-50/90 dark:bg-[#050914]/80 border-indigo-200 dark:border-sky-400/25 text-slate-900 dark:text-white'
                                    }`}
                                  >
                                    {msg.sharedRef.mediaUrl && (
                                      <img
                                        src={msg.sharedRef.mediaUrl}
                                        alt={msg.sharedRef.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-36 object-cover"
                                      />
                                    )}
                                    <div className="p-2.5 space-y-0.5">
                                      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-80">
                                        {msg.sharedRef.kind === 'reel' ? (
                                          <VideoIcon className="w-3 h-3" />
                                        ) : (
                                          <Film className="w-3 h-3" />
                                        )}
                                        <span>Shared {msg.sharedRef.kind}</span>
                                      </div>
                                      <p className="text-xs font-semibold line-clamp-1">
                                        {msg.sharedRef.title}
                                      </p>
                                      <p className="text-[11px] opacity-80 line-clamp-2">
                                        {msg.sharedRef.authorName} · {msg.sharedRef.subtitle}
                                      </p>
                                    </div>
                                  </button>
                                )}

                                {msg.text && (
                                  <p className="break-words whitespace-pre-wrap">{msg.text}</p>
                                )}

                                {/* Timestamp + Edited + Delivery Status */}
                                <div
                                  className={`flex items-center gap-1 mt-1 text-[10px] font-mono ${
                                    isMine
                                      ? 'justify-end text-sky-100/85'
                                      : 'justify-start text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {msg.editedAtMs && <span className="italic">edited ·</span>}
                                  <span>{msg.createdAtLabel}</span>
                                  {isMine && (
                                    <span
                                      title={
                                        msg.status === 'read'
                                          ? 'Read'
                                          : msg.status === 'delivered'
                                            ? 'Delivered'
                                            : 'Sent'
                                      }
                                      className="inline-flex items-center"
                                    >
                                      {msg.status === 'read' ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-sky-200" />
                                      ) : msg.status === 'delivered' ? (
                                        <CheckCheck className="w-3.5 h-3.5 text-white/70" />
                                      ) : (
                                        <Check className="w-3.5 h-3.5 text-white/70" />
                                      )}
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>

                          {/* Quick Action Trigger Button (visible on desktop hover) */}
                          {!msg.deletedForAll && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveActionMsgId(isActionsOpen ? null : msg.id);
                              }}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 transition-opacity shrink-0"
                              aria-label="Message actions"
                            >
                              <Smile className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {/* Message Reactions Strip */}
                        {reactionEntries.length > 0 && !msg.deletedForAll && (
                          <div
                            className={`flex flex-wrap gap-1 mt-1 ${
                              isMine ? 'mr-1 justify-end' : 'ml-9 justify-start'
                            }`}
                          >
                            {reactionEntries.map(([emoji, uids]) => {
                              const iReacted = uids.includes(currentUid);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() =>
                                    void onToggleReaction(activeConversation.id, msg.id, emoji)
                                  }
                                  className={`px-2 py-0.5 rounded-full text-xs inline-flex items-center gap-1 border transition-transform active:scale-95 ${
                                    iReacted
                                      ? 'bg-blue-500/20 border-blue-500/60 dark:border-sky-400/60 text-slate-900 dark:text-white'
                                      : 'bg-white/90 dark:bg-[#0D1633] border-indigo-200 dark:border-sky-400/20 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <span>{emoji}</span>
                                  {uids.length > 1 && (
                                    <span className="font-mono text-[10px]">{uids.length}</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Expanded Action Popover (Reply / React / Forward / Edit / Delete) */}
                        {isActionsOpen && !msg.deletedForAll && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`mt-1.5 bobble-surface p-2 shadow-xl border border-indigo-200 dark:border-sky-400/30 z-20 animate-page-enter space-y-2 ${
                              isMine ? 'mr-1' : 'ml-9'
                            }`}
                          >
                            <div className="flex items-center gap-1">
                              {QUICK_REACTIONS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => {
                                    setActiveActionMsgId(null);
                                    void onToggleReaction(activeConversation.id, msg.id, emoji);
                                  }}
                                  className="w-8 h-8 rounded-full hover:bg-indigo-100 dark:hover:bg-[#132048] text-base flex items-center justify-center hover:scale-110 transition-transform"
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                            <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-indigo-100 dark:border-sky-400/15">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsg(null);
                                  setReplyingTo(msg);
                                  setActiveActionMsgId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-100/70 dark:hover:bg-[#132048] inline-flex items-center gap-1"
                              >
                                <Reply className="w-3.5 h-3.5" />
                                Reply
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setForwardingMsg(msg);
                                  setActiveActionMsgId(null);
                                }}
                                className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-100/70 dark:hover:bg-[#132048] inline-flex items-center gap-1"
                              >
                                <Forward className="w-3.5 h-3.5" />
                                Forward
                              </button>
                              {isMine && msg.type === 'text' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setEditingMsg(msg);
                                    setDraft(msg.text);
                                    setActiveActionMsgId(null);
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-blue-600 dark:text-sky-300 hover:bg-blue-500/10 inline-flex items-center gap-1"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Edit
                                </button>
                              )}
                              {isMine && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveActionMsgId(null);
                                    void onDeleteMessage(activeConversation.id, msg.id, true);
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })
              )}

              {/* Live Typing Bubble */}
              {peerIsTyping && (
                <div className="flex items-end gap-2 animate-page-enter">
                  <Avatar user={otherProfile} size="xs" />
                  <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-sm bg-white/95 dark:bg-[#0B142C]/90 border border-indigo-200 dark:border-sky-400/20 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 dark:bg-sky-400 animate-bounce" />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-sky-400 animate-bounce"
                      style={{ animationDelay: '150ms' }}
                    />
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-purple-500 dark:bg-violet-400 animate-bounce"
                      style={{ animationDelay: '300ms' }}
                    />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Blocked Banner or Composer */}
            {isChatBlocked ? (
              <div className="p-4 border-t border-indigo-200 dark:border-sky-400/20 bg-white/90 dark:bg-[#0B1224]/90 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
                  <Ban className="w-4 h-4 shrink-0" />
                  <span>
                    {isPeerBlockedByMe
                      ? `You blocked @${otherProfile.username}. Unblock to resume messaging.`
                      : 'Messaging is unavailable in this conversation.'}
                  </span>
                </div>
                {isPeerBlockedByMe && (
                  <button
                    type="button"
                    onClick={() => void onToggleBlockUser(otherProfile.uid, activeConversation.id)}
                    className="bobble-btn px-3.5 py-1.5 bg-amber-500 text-slate-950 text-xs font-bold"
                  >
                    Unblock
                  </button>
                )}
              </div>
            ) : (
              <div className="border-t border-indigo-200 dark:border-sky-400/20 bg-white/90 dark:bg-[#0B1224]/90 backdrop-blur-md relative z-20">
                {/* Reply / Edit Banner */}
                {(replyingTo || editingMsg) && (
                  <div className="px-4 py-2 bg-indigo-50/85 dark:bg-[#070E24] border-b border-indigo-200 dark:border-sky-400/15 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1 border-l-2 border-blue-500 dark:border-sky-400 pl-2.5">
                      <p className="font-semibold text-blue-600 dark:text-sky-400">
                        {editingMsg
                          ? 'Editing message'
                          : `Replying to ${
                              replyingTo?.senderUid === currentUid
                                ? 'yourself'
                                : otherProfile.displayName
                            }`}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 truncate">
                        {editingMsg
                          ? editingMsg.text
                          : replyingTo?.text ||
                            replyingTo?.mediaName ||
                            replyingTo?.sharedRef?.title ||
                            'Attachment'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(null);
                        if (editingMsg) {
                          setEditingMsg(null);
                          setDraft('');
                        }
                      }}
                      className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                      aria-label="Cancel reply or edit"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Pending Attachment Pre-Send Preview */}
                {pendingMedia && (
                  <div className="px-4 py-2.5 bg-indigo-50/75 dark:bg-[#070E24] border-b border-indigo-200 dark:border-sky-400/15 flex items-center gap-3">
                    {pendingMedia.type === 'image' || pendingMedia.type === 'gif' ? (
                      <img
                        src={pendingMedia.previewUrl}
                        alt={pendingMedia.name}
                        className="w-16 h-16 rounded-xl object-cover border border-indigo-200 dark:border-sky-400/25 shrink-0"
                      />
                    ) : pendingMedia.type === 'video' ? (
                      <video
                        src={pendingMedia.previewUrl}
                        className="w-20 h-16 rounded-xl object-cover bg-black border border-indigo-200 dark:border-sky-400/25 shrink-0"
                      />
                    ) : pendingMedia.type === 'audio' ? (
                      <div className="flex-1 min-w-0">
                        <audio src={pendingMedia.previewUrl} controls className="w-full h-9" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5 text-blue-500 dark:text-sky-400" />
                      </div>
                    )}

                    {pendingMedia.type !== 'audio' && (
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {pendingMedia.name}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {pendingMedia.type.toUpperCase()}
                          {pendingMedia.size ? ` · ${formatBytes(pendingMedia.size)}` : ''}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (pendingMedia.previewUrl.startsWith('blob:')) {
                          URL.revokeObjectURL(pendingMedia.previewUrl);
                        }
                        setPendingMedia(null);
                      }}
                      className="p-1.5 rounded-xl bg-white dark:bg-[#132048] text-slate-500 hover:text-rose-500 border border-indigo-200 dark:border-sky-400/20 shrink-0"
                      aria-label="Remove attachment"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {attachError && (
                  <div className="px-4 py-1.5 bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs flex items-center justify-between gap-2">
                    <span>{attachError}</span>
                    <button type="button" onClick={() => setAttachError('')}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Popover Menus anchored above composer */}
                {showAttachMenu && (
                  <div className="absolute left-3 bottom-16 bobble-surface p-2.5 shadow-2xl border border-indigo-200 dark:border-sky-400/30 z-30 animate-page-enter grid grid-cols-3 gap-2 w-72">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl hover:bg-indigo-100/80 dark:hover:bg-[#132048] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-sky-400 text-white flex items-center justify-center shadow">
                        <ImageIcon className="w-5 h-5" />
                      </span>
                      Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl hover:bg-indigo-100/80 dark:hover:bg-[#132048] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center shadow">
                        <VideoIcon className="w-5 h-5" />
                      </span>
                      Video
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false);
                        setShowEmojiPicker(false);
                        setShowGifPicker(true);
                      }}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl hover:bg-indigo-100/80 dark:hover:bg-[#132048] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-500 text-white flex items-center justify-center shadow font-bold text-xs">
                        GIF
                      </span>
                      GIFs
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu(false);
                        setShowGifPicker(false);
                        setShowEmojiPicker(true);
                      }}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl hover:bg-indigo-100/80 dark:hover:bg-[#132048] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shadow">
                        <Smile className="w-5 h-5" />
                      </span>
                      Emoji
                    </button>
                    <button
                      type="button"
                      onClick={() => void startVoiceRecording()}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl hover:bg-indigo-100/80 dark:hover:bg-[#132048] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-pink-500 text-white flex items-center justify-center shadow">
                        <Mic className="w-5 h-5" />
                      </span>
                      Voice
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex flex-col items-center gap-1.5 p-2.5 rounded-2xl hover:bg-indigo-100/80 dark:hover:bg-[#132048] text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow">
                        <FileText className="w-5 h-5" />
                      </span>
                      File
                    </button>
                  </div>
                )}

                {showEmojiPicker && (
                  <div className="absolute left-3 bottom-16 z-30">
                    <EmojiPickerPopover
                      onSelect={(emoji) => setDraft((prev) => `${prev}${emoji}`)}
                      onClose={() => setShowEmojiPicker(false)}
                    />
                  </div>
                )}

                {showGifPicker && (
                  <div className="absolute left-3 bottom-16 z-30">
                    <GifPickerPopover
                      onSelectGif={handleSelectGif}
                      onClose={() => setShowGifPicker(false)}
                    />
                  </div>
                )}

                {/* Hidden File Inputs */}
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => {
                    handlePickedFile(e.target.files?.[0], 'image');
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  onChange={(e) => {
                    handlePickedFile(e.target.files?.[0], 'video');
                    e.target.value = '';
                  }}
                  className="hidden"
                />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.txt,.csv,.zip,.doc,.docx"
                  onChange={(e) => {
                    handlePickedFile(e.target.files?.[0], 'file');
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {/* Active Voice Recording Bar OR Normal Composer */}
                {isRecording ? (
                  <div className="p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-rose-500 font-semibold text-xs">
                      <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
                      <span>Recording voice... {formatDuration(recordingSec)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => stopVoiceRecording(true)}
                        className="bobble-btn px-3 py-2 bg-slate-200 dark:bg-[#132048] text-slate-700 dark:text-slate-300 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => stopVoiceRecording(false)}
                        className="bobble-btn neon-cta px-3.5 py-2 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Square className="w-3.5 h-3.5 fill-white" />
                        Done
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSend} className="p-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAttachMenu((v) => !v);
                        setShowEmojiPicker(false);
                        setShowGifPicker(false);
                      }}
                      className={`min-h-[42px] min-w-[42px] rounded-2xl flex items-center justify-center transition-colors shrink-0 ${
                        showAttachMenu
                          ? 'neon-cta text-white'
                          : 'bg-indigo-50 dark:bg-[#111C38] text-blue-600 dark:text-sky-300 border border-indigo-200 dark:border-sky-400/20 hover:border-blue-400'
                      }`}
                      aria-label="Attach media or files"
                      title="Attach photo, video, GIF, emoji, voice, or file"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowEmojiPicker((v) => !v);
                        setShowAttachMenu(false);
                        setShowGifPicker(false);
                      }}
                      className="hidden sm:flex min-h-[42px] min-w-[42px] rounded-2xl items-center justify-center bg-indigo-50 dark:bg-[#111C38] text-amber-500 dark:text-amber-300 border border-indigo-200 dark:border-sky-400/20 hover:border-blue-400 shrink-0"
                      aria-label="Insert emoji"
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    <input
                      type="text"
                      value={draft}
                      onChange={(e) => handleDraftChange(e.target.value)}
                      maxLength={2000}
                      placeholder={
                        editingMsg
                          ? 'Edit your message...'
                          : pendingMedia
                            ? 'Add a caption (optional)...'
                            : `Message @${otherProfile.username}...`
                      }
                      className="flex-1 min-w-0 bg-indigo-50/75 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-2xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
                    />

                    {!draft.trim() && !pendingMedia && !editingMsg ? (
                      <button
                        type="button"
                        onClick={() => void startVoiceRecording()}
                        className="bobble-btn min-h-[42px] min-w-[42px] p-2.5 bg-indigo-50 dark:bg-[#111C38] border border-indigo-200 dark:border-sky-400/25 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0"
                        aria-label="Record voice message"
                        title="Record voice message"
                      >
                        <Mic className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={sending || (!draft.trim() && !pendingMedia)}
                        className="bobble-btn neon-cta min-h-[42px] min-w-[42px] p-2.5 disabled:opacity-40 text-white flex items-center justify-center shrink-0"
                        aria-label="Send message"
                      >
                        {sending ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </form>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500/20 to-purple-500/25 border border-indigo-200 dark:border-sky-400/30 flex items-center justify-center">
              <MessageSquare className="w-7 h-7 text-blue-600 dark:text-sky-400" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Select a conversation
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                Pick a conversation from the left or click New to message any Magic Blue member in real time.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Media Lightbox Modal */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-page-enter"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white px-2">
              <span className="text-xs font-medium truncate">{lightboxMedia.title}</span>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxMedia.url}
                  download={lightboxMedia.title}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                  aria-label="Download image"
                >
                  <Download className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxMedia(null)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                  aria-label="Close image preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={lightboxMedia.url}
              alt={lightboxMedia.title}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </div>
        </div>
      )}

      {/* Destructive Action Confirmation Dialog */}
      {confirmDialog && activeConversation && otherProfile && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 animate-page-enter"
          onClick={() => setConfirmDialog(null)}
        >
          <div
            className="w-full max-w-sm bobble-surface p-5 space-y-4 border border-indigo-200 dark:border-sky-400/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {confirmDialog.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {confirmDialog.body}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="bobble-btn px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-indigo-100/70 dark:hover:bg-[#132048]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const kind = confirmDialog.kind;
                  setConfirmDialog(null);
                  if (kind === 'clear') {
                    await onClearChat(activeConversation.id);
                  } else if (kind === 'delete') {
                    await onDeleteConversation(activeConversation.id);
                  } else if (kind === 'block') {
                    await onToggleBlockUser(otherProfile.uid, activeConversation.id);
                  }
                }}
                className="bobble-btn px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                {confirmDialog.cta}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Message Modal */}
      {forwardingMsg && (
        <ShareTargetModal
          title="Forward Message"
          subtitle="Choose a Magic Blue member to forward this message to"
          forwardPreview={
            forwardingMsg.text ||
            forwardingMsg.mediaName ||
            forwardingMsg.sharedRef?.title ||
            'Media message'
          }
          currentUid={currentUid}
          profiles={profiles}
          conversations={conversations}
          blockedUids={blockedUids}
          onSendToUser={async (targetUid) => {
            await onForwardMessageToUser(targetUid, forwardingMsg);
          }}
          onClose={() => setForwardingMsg(null)}
        />
      )}
    </div>
  );
}
