export type ThemeMode = 'dark' | 'light';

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
  suspended?: boolean;
  isEditorial?: boolean;
}

export interface UserPresence {
  uid: string;
  online: boolean;
  lastSeenMs: number;
  updatedAtMs: number;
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

export interface SocialPost {
  id: string;
  authorUid: string;
  mediaType: 'photo' | 'video' | 'text';
  caption: string;
  filmTitle?: string;
  mediaUrl?: string;
  posterUrl?: string;
  hasLocalMedia: boolean;
  isAiGenerated?: boolean;
  aiPrompt?: string;
  tags: string[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAtLabel: string;
  createdAtMs: number;
  isEditorial?: boolean;
}

export interface PostComment {
  id: string;
  postId: string;
  authorUid: string;
  text: string;
  createdAtLabel: string;
  createdAtMs: number;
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
  type: 'like' | 'comment' | 'follow' | 'message';
  reviewId?: string;
  postId?: string;
  videoId?: string;
  conversationId?: string;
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

export type DirectMessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'gif'
  | 'audio'
  | 'file'
  | 'post'
  | 'reel';

export type MessageDeliveryStatus = 'sent' | 'delivered' | 'read';

export interface ReplyReference {
  messageId: string;
  senderUid: string;
  preview: string;
  type: string;
}

export interface SharedContentRef {
  kind: 'post' | 'review' | 'reel';
  itemId: string;
  title: string;
  subtitle: string;
  authorName: string;
  mediaUrl: string;
}

export interface MessageReaction {
  id: string;
  conversationId: string;
  messageId: string;
  uid: string;
  emoji: string;
  createdAtMs: number;
}

export interface Conversation {
  id: string;
  participants: string[];
  lastMessage: string;
  lastMessageId?: string;
  lastMessageType?: DirectMessageType;
  lastSenderUid: string;
  unreadP0: number;
  unreadP1: number;
  mutedBy: string[];
  hiddenBy: string[];
  clearedAtMsP0: number;
  clearedAtMsP1: number;
  typingP0UntilMs: number;
  typingP1UntilMs: number;
  lastReadAtMsP0: number;
  lastReadAtMsP1: number;
  deliveredAtMsP0: number;
  deliveredAtMsP1: number;
  createdAtMs: number;
  updatedAtMs: number;
  updatedAtLabel: string;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderUid: string;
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
  status: MessageDeliveryStatus;
  deliveredAtMs?: number;
  readAtMs?: number;
  editedAtMs?: number;
  deletedForAll?: boolean;
  createdAtLabel: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

export interface GifItem {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
  width: number;
  height: number;
}

export interface UploadedChatMedia {
  url: string;
  name: string;
  mimeType: string;
  size: number;
  category: 'image' | 'video' | 'audio' | 'file';
}

export interface ModerationReport {
  id: string;
  reporterUid: string;
  targetType: 'post' | 'review' | 'video' | 'user';
  targetId: string;
  targetLabel?: string;
  targetAuthorUid?: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  adminNote?: string;
  createdAtLabel: string;
  createdAtMs: number;
}
