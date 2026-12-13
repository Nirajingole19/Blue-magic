import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MessageSquare,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import type {
  CinephileProfile,
  Conversation,
  DirectMessage,
} from '../types/cinema';
import { Avatar } from './CinemaPrimitives';

interface MessagesViewProps {
  currentUid: string | null;
  profiles: Record<string, CinephileProfile>;
  conversations: Conversation[];
  activeConversationId: string | null;
  messages: DirectMessage[];
  onSelectConversation: (conversationId: string | null) => void;
  onStartConversation: (targetUid: string) => Promise<void> | void;
  onSendMessage: (conversationId: string, text: string) => Promise<void> | void;
  onDeleteMessage: (conversationId: string, messageId: string) => Promise<void> | void;
  onOpenProfile: (uid: string) => void;
  onRequestAuth: () => void;
}

export function MessagesView({
  currentUid,
  profiles,
  conversations,
  activeConversationId,
  messages,
  onSelectConversation,
  onStartConversation,
  onSendMessage,
  onDeleteMessage,
  onOpenProfile,
  onRequestAuth,
}: MessagesViewProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showNewPicker, setShowNewPicker] = useState(false);
  const [peopleSearch, setPeopleSearch] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeConversationId]);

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

  const otherProfile = otherParticipantUid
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

  const availablePeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return Object.values(profiles)
      .filter((p) => p.uid !== currentUid && !p.isEditorial)
      .filter((p) => {
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.username.toLowerCase().includes(q)
        );
      });
  }, [profiles, currentUid, peopleSearch]);

  if (!currentUid) {
    return (
      <div className="bobble-surface p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-sky-400/30 flex items-center justify-center mx-auto">
          <MessageSquare className="w-6 h-6 text-sky-400" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold text-white">
            Private Messages
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Sign in with Google to start private 1-on-1 conversations with fellow creators and cinephiles.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestAuth}
          className="bobble-btn px-5 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-sm font-semibold shadow-lg shadow-blue-900/40"
        >
          Sign In to Message
        </button>
      </div>
    );
  }

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversationId || !draft.trim() || sending) return;
    setSending(true);
    try {
      await onSendMessage(activeConversationId, draft.trim());
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bobble-surface overflow-hidden flex h-[calc(100dvh-160px)] md:h-[78vh] min-h-[480px]">
      {/* Conversation List Pane */}
      <div
        className={`w-full md:w-80 border-r border-[#1C2B4F] flex flex-col ${
          activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-[#1C2B4F] flex items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold text-white">Messages</h1>
            <p className="text-xs text-slate-400">Private conversations</p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewPicker((v) => !v)}
            className="bobble-btn px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600 border border-sky-400/35 text-xs font-semibold text-sky-300 hover:text-white flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>
        </div>

        {showNewPicker && (
          <div className="p-3 bg-[#050914]/90 border-b border-[#1C2B4F] space-y-2.5 max-h-64 overflow-y-auto">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                placeholder="Find member to message..."
                className="w-full bg-[#0B1224] border border-[#1C2B4F] focus:border-sky-400 focus:outline-none rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500"
              />
            </div>
            {availablePeople.length === 0 ? (
              <p className="text-[11px] text-slate-500 py-2 text-center">
                No other registered members found yet.
              </p>
            ) : (
              <div className="space-y-1">
                {availablePeople.map((person) => (
                  <button
                    key={person.uid}
                    type="button"
                    onClick={async () => {
                      await onStartConversation(person.uid);
                      setShowNewPicker(false);
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-[#111C38] transition-colors text-left"
                  >
                    <Avatar user={person} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">
                        {person.displayName}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 truncate">
                        @{person.username}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-[#1C2B4F]/60">
          {conversations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <MessageSquare className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-xs text-slate-400">
                No conversations yet. Click <span className="text-sky-300 font-semibold">New</span> above or visit a creator&apos;s profile to send a message.
              </p>
            </div>
          ) : (
            conversations.map((conv) => {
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
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={`w-full flex items-center gap-3 p-3.5 text-left transition-colors ${
                    isActive
                      ? 'bg-blue-600/20 border-r-2 border-sky-400'
                      : 'hover:bg-[#111C38]/70'
                  }`}
                >
                  <Avatar user={peer} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-sm font-semibold text-white truncate">
                        {peer.displayName}
                      </p>
                      <span className="font-mono text-[10px] text-slate-500 shrink-0">
                        {conv.updatedAtLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {conv.lastSenderUid === currentUid ? 'You: ' : ''}
                      {conv.lastMessage || 'Start chatting...'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chat Thread Pane */}
      <div
        className={`flex-1 flex flex-col bg-[#050914]/55 ${
          !activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {activeConversation && otherProfile ? (
          <>
            <div className="px-4 py-3 border-b border-[#1C2B4F] flex items-center justify-between gap-3 bg-[#0B1224]/70">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => onSelectConversation(null)}
                  className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-[#111C38]"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <Avatar
                  user={otherProfile}
                  size="sm"
                  onClick={() => onOpenProfile(otherProfile.uid)}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(otherProfile.uid)}
                      className="text-sm font-semibold text-white hover:text-sky-400 truncate"
                    >
                      {otherProfile.displayName}
                    </button>
                    {otherProfile.verified && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 truncate">
                    @{otherProfile.username}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-500">
                  Say hello to @{otherProfile.username} to start your private conversation.
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderUid === currentUid;
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2 ${
                        isMine ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {isMine && (
                        <button
                          type="button"
                          onClick={() =>
                            onDeleteMessage(activeConversation.id, msg.id)
                          }
                          className="p-1 text-slate-600 hover:text-sky-400 transition-colors"
                          aria-label="Delete message"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                          isMine
                            ? 'bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-md shadow-blue-950/50 rounded-br-sm'
                            : 'bg-[#0B1224] border border-[#1C2B4F] text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        <p className="break-words">{msg.text}</p>
                        <p
                          className={`font-mono text-[10px] mt-1 ${
                            isMine ? 'text-sky-100/80 text-right' : 'text-slate-500'
                          }`}
                        >
                          {msg.createdAtLabel}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="p-3.5 border-t border-[#1C2B4F] bg-[#0B1224]/80 flex items-center gap-2.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
                placeholder={`Message @${otherProfile.username}...`}
                className="flex-1 bg-[#050914] border border-[#1C2B4F] focus:border-sky-400 focus:outline-none rounded-2xl px-4 py-2.5 text-sm text-white placeholder-slate-500"
              />
              <button
                type="submit"
                disabled={!draft.trim() || sending}
                className="bobble-btn p-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-40 text-white"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <MessageSquare className="w-10 h-10 text-sky-400/50" />
            <p className="text-sm font-semibold text-white">
              Select a conversation
            </p>
            <p className="text-xs text-slate-400 max-w-xs">
              Pick a member from the left or click New to start a private conversation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
