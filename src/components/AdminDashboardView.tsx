import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Flag,
  Shield,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  CinemaVideo,
  CinephileProfile,
  FilmReview,
  ModerationReport,
  SocialPost,
} from '../types/cinema';
import { Avatar } from './CinemaPrimitives';

interface AdminDashboardViewProps {
  isAdmin: boolean;
  currentUid: string | null;
  profiles: CinephileProfile[];
  posts: SocialPost[];
  reviews: FilmReview[];
  videos: CinemaVideo[];
  reports: ModerationReport[];
  onToggleVerifyUser: (profile: CinephileProfile) => Promise<void> | void;
  onToggleSuspendUser: (profile: CinephileProfile) => Promise<void> | void;
  onDeletePost: (post: SocialPost) => Promise<void> | void;
  onDeleteReview: (reviewId: string) => Promise<void> | void;
  onDeleteVideo: (video: CinemaVideo) => Promise<void> | void;
  onUpdateReportStatus: (
    report: ModerationReport,
    status: 'resolved' | 'dismissed',
    note?: string
  ) => Promise<void> | void;
  onDeleteReportedTarget: (report: ModerationReport) => Promise<void> | void;
  onRequestAuth: () => void;
}

export function AdminDashboardView({
  isAdmin,
  currentUid,
  profiles,
  posts,
  reviews,
  videos,
  reports,
  onToggleVerifyUser,
  onToggleSuspendUser,
  onDeletePost,
  onDeleteReview,
  onDeleteVideo,
  onUpdateReportStatus,
  onDeleteReportedTarget,
  onRequestAuth,
}: AdminDashboardViewProps) {
  const [section, setSection] = useState<'reports' | 'users' | 'content'>('reports');
  const [search, setSearch] = useState('');

  const communityUsers = useMemo(
    () =>
      profiles
        .filter((p) => !p.isEditorial)
        .filter((p) => {
          const q = search.trim().toLowerCase();
          if (!q) return true;
          return (
            p.displayName.toLowerCase().includes(q) ||
            p.username.toLowerCase().includes(q) ||
            p.uid.toLowerCase().includes(q)
          );
        }),
    [profiles, search]
  );

  const openReportsCount = reports.filter((r) => r.status === 'open').length;

  if (!isAdmin) {
    return (
      <div className="bobble-surface p-8 text-center space-y-4 animate-page-enter">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500/15 to-purple-500/20 border border-indigo-200 dark:border-sky-400/35 flex items-center justify-center mx-auto">
          <Shield className="w-6 h-6 text-blue-600 dark:text-sky-400" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Admin Console
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {currentUid
              ? 'This moderation console is restricted to authorized platform administrators.'
              : 'Sign in with your administrator Google account to manage users, posts, and reports.'}
          </p>
        </div>
        {!currentUid && (
          <button
            type="button"
            onClick={onRequestAuth}
            className="bobble-btn neon-cta min-h-[44px] px-5 py-2.5 text-white text-sm font-semibold"
          >
            Sign In as Admin
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-page-enter">
      {/* Admin Header + Stats */}
      <div className="bobble-surface p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-sky-400" />
              Admin Moderation
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Manage registered users, community posts, and moderation reports.
            </p>
          </div>
          <div className="inline-flex p-1.5 rounded-2xl bg-indigo-50/90 dark:bg-[#050914] border border-indigo-200 dark:border-sky-400/20">
            {(
              [
                { id: 'reports', label: `Reports (${openReportsCount})` },
                { id: 'users', label: `Users (${communityUsers.length})` },
                { id: 'content', label: 'Posts & Reels' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`bobble-btn min-h-[38px] px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                  section === tab.id
                    ? 'neon-cta text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bobble-subcard p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Open Reports</p>
            <p className="font-mono text-2xl font-bold text-amber-500 dark:text-amber-400 tabular-nums mt-1">
              {openReportsCount}
            </p>
          </div>
          <div className="bobble-subcard p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Members</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {communityUsers.length}
            </p>
          </div>
          <div className="bobble-subcard p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Community Posts</p>
            <p className="font-mono text-2xl font-bold text-blue-600 dark:text-sky-400 tabular-nums mt-1">
              {posts.filter((p) => !p.isEditorial).length}
            </p>
          </div>
          <div className="bobble-subcard p-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Reviews & Reels</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-1">
              {reviews.filter((r) => !r.isEditorial).length +
                videos.filter((v) => !v.isEditorial).length}
            </p>
          </div>
        </div>
      </div>

      {/* Reports Queue */}
      {section === 'reports' && (
        <div className="space-y-3">
          {reports.length === 0 ? (
            <div className="bobble-surface p-8 text-center space-y-2">
              <Flag className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No reports in queue
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                User-submitted reports on posts, reviews, videos, or profiles will appear here.
              </p>
            </div>
          ) : (
            reports.map((report) => (
              <div key={report.id} className="bobble-surface p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <span className="font-semibold text-blue-600 dark:text-sky-300 uppercase">
                      {report.targetType}
                    </span>
                    <span>·</span>
                    <span className="font-mono">{report.createdAtLabel}</span>
                    <span>·</span>
                    <span
                      className={
                        report.status === 'open'
                          ? 'text-amber-500 dark:text-amber-400 font-semibold'
                          : report.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {report.status}
                    </span>
                  </div>
                </div>
                {report.targetLabel && (
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {report.targetLabel}
                  </p>
                )}
                <p className="text-xs text-slate-700 dark:text-slate-300 bobble-subcard p-3">
                  Reason: {report.reason}
                </p>

                {report.status === 'open' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {report.targetType !== 'user' && (
                      <button
                        type="button"
                        onClick={() => onDeleteReportedTarget(report)}
                        className="bobble-btn min-h-[38px] px-3 py-1.5 bg-red-500/10 dark:bg-red-600/20 hover:bg-red-600 border border-red-500/35 text-xs font-semibold text-red-700 dark:text-red-200 hover:text-white flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove Content & Resolve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateReportStatus(report, 'resolved', 'Reviewed by admin')
                      }
                      className="bobble-btn min-h-[38px] px-3 py-1.5 bg-blue-500/10 dark:bg-blue-600/20 hover:bg-blue-600 border border-blue-400/35 dark:border-sky-400/35 text-xs font-semibold text-blue-700 dark:text-sky-300 hover:text-white flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Resolved
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateReportStatus(report, 'dismissed', 'No violation found')
                      }
                      className="bobble-btn min-h-[38px] px-3 py-1.5 bg-white/85 dark:bg-[#050914] hover:bg-indigo-100/70 dark:hover:bg-[#111C38] border border-indigo-200 dark:border-sky-400/20 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Users Management */}
      {section === 'users' && (
        <div className="space-y-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter registered members by name or @username..."
            className="w-full bg-white/90 dark:bg-[#0B1224] border border-indigo-200 dark:border-sky-400/20 focus:border-blue-500 dark:focus:border-sky-400 focus:outline-none rounded-2xl px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
          />

          {communityUsers.length === 0 ? (
            <div className="bobble-surface p-8 text-center space-y-2">
              <Users className="w-8 h-8 text-slate-400 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                No registered users yet
              </p>
            </div>
          ) : (
            communityUsers.map((user) => (
              <div
                key={user.uid}
                className="bobble-surface p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar user={user} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {user.displayName}
                      </p>
                      {user.verified && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
                      )}
                      {user.suspended && (
                        <span className="text-[11px] font-semibold text-red-500 dark:text-red-400">
                          · Suspended
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      @{user.username} · {user.followersCount} followers
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleVerifyUser(user)}
                    className={`bobble-btn min-h-[38px] px-3 py-1.5 text-xs font-semibold border ${
                      user.verified
                        ? 'bg-blue-500/15 border-blue-500/40 dark:border-sky-400/50 text-blue-700 dark:text-sky-300'
                        : 'bg-white/85 dark:bg-[#050914] border-indigo-200 dark:border-sky-400/20 text-slate-700 dark:text-slate-300 hover:border-blue-500 dark:hover:border-sky-400/40'
                    }`}
                  >
                    {user.verified ? 'Verified' : 'Verify'}
                  </button>
                  {user.uid !== currentUid && (
                    <button
                      type="button"
                      onClick={() => onToggleSuspendUser(user)}
                      className={`bobble-btn min-h-[38px] px-3 py-1.5 text-xs font-semibold border flex items-center gap-1 ${
                        user.suspended
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-200'
                          : 'bg-red-500/10 dark:bg-red-500/15 border-red-500/35 text-red-700 dark:text-red-200 hover:bg-red-600 hover:text-white'
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {user.suspended ? 'Restore' : 'Suspend'}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Posts, Reviews & Videos Management */}
      {section === 'content' && (
        <div className="space-y-3">
          {posts
            .filter((p) => !p.isEditorial)
            .map((post) => (
              <div
                key={post.id}
                className="bobble-surface p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-mono text-blue-600 dark:text-sky-400">
                    POST ({post.mediaType}) · {post.createdAtLabel}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-white line-clamp-2">
                    {post.caption}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeletePost(post)}
                  className="bobble-btn min-h-[38px] px-3 py-1.5 bg-red-500/10 dark:bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-xs font-semibold text-red-700 dark:text-red-200 hover:text-white shrink-0 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            ))}

          {reviews
            .filter((r) => !r.isEditorial)
            .map((rev) => (
              <div
                key={rev.id}
                className="bobble-surface p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-mono text-blue-600 dark:text-sky-400">
                    REVIEW · {rev.filmTitle} · {rev.createdAtLabel}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-white line-clamp-2">
                    {rev.reviewText}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteReview(rev.id)}
                  className="bobble-btn min-h-[38px] px-3 py-1.5 bg-red-500/10 dark:bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-xs font-semibold text-red-700 dark:text-red-200 hover:text-white shrink-0 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            ))}

          {videos
            .filter((v) => !v.isEditorial)
            .map((vid) => (
              <div
                key={vid.id}
                className="bobble-surface p-4 flex items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-xs font-mono text-blue-600 dark:text-sky-400">
                    REEL · {vid.title} · {vid.createdAtLabel}
                  </p>
                  <p className="text-sm text-slate-800 dark:text-white line-clamp-2">
                    {vid.caption}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteVideo(vid)}
                  className="bobble-btn min-h-[38px] px-3 py-1.5 bg-red-500/10 dark:bg-red-600/20 hover:bg-red-600 border border-red-500/40 text-xs font-semibold text-red-700 dark:text-red-200 hover:text-white shrink-0 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              </div>
            ))}

          {posts.filter((p) => !p.isEditorial).length === 0 &&
            reviews.filter((r) => !r.isEditorial).length === 0 &&
            videos.filter((v) => !v.isEditorial).length === 0 && (
              <div className="bobble-surface p-8 text-center text-xs text-slate-600 dark:text-slate-400">
                No user-submitted posts, reviews, or video reels yet.
              </div>
            )}
        </div>
      )}
    </div>
  );
}
