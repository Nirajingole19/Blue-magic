import React, { useState } from 'react';
import { Clapperboard, Star } from 'lucide-react';
import type { CinephileProfile } from '../types/cinema';

export function getInitials(name?: string): string {
  return (name || 'M')
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function extractHashtags(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9_]+/g) || [];
  return Array.from(new Set(matches.map((t) => t.slice(1).toLowerCase()))).slice(0, 10);
}

export function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): void {
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
  } catch {
    // ignore clipboard fallback failures
  }
}

export function Avatar({
  user,
  size = 'md',
  onClick,
  className = '',
}: {
  user?: Partial<CinephileProfile> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onClick?: () => void;
  className?: string;
}) {
  const sizeClasses = {
    xs: 'w-7 h-7 text-[11px]',
    sm: 'w-9 h-9 text-xs',
    md: 'w-11 h-11 text-sm',
    lg: 'w-20 h-20 text-2xl',
  }[size];

  const gradient = user?.avatarGradient || 'from-blue-600 via-indigo-600 to-violet-600';

  const content = user?.avatarUrl ? (
    <img
      src={user.avatarUrl}
      alt={user.displayName || 'User'}
      referrerPolicy="no-referrer"
      className="w-full h-full object-cover"
    />
  ) : (
    <div
      className={`w-full h-full bg-gradient-to-br ${gradient} flex items-center justify-center font-semibold text-white select-none`}
    >
      {getInitials(user?.displayName || user?.username)}
    </div>
  );

  if (!onClick) {
    return (
      <div
        className={`relative shrink-0 rounded-full overflow-hidden ring-2 ring-indigo-200 dark:ring-sky-400/35 shadow-sm shadow-blue-900/20 ${sizeClasses} ${className}`}
        aria-label={user?.displayName || 'Cinephile avatar'}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative shrink-0 rounded-full overflow-hidden ring-2 ring-indigo-200 dark:ring-sky-400/35 cursor-pointer hover:ring-blue-500 dark:hover:ring-sky-300 transition-all active:scale-95 ${sizeClasses} ${className}`}
      aria-label={user?.displayName || 'Cinephile avatar'}
    >
      {content}
    </button>
  );
}

export function StarRatingDisplay({
  rating,
  size = 'sm',
  showNumeric = true,
}: {
  rating: number;
  size?: 'xs' | 'sm' | 'md';
  showNumeric?: boolean;
}) {
  const starSize = size === 'xs' ? 'w-3.5 h-3.5' : size === 'md' ? 'w-4.5 h-4.5' : 'w-4 h-4';
  const rounded = Math.round(rating);

  return (
    <div className="inline-flex items-center gap-1.5" aria-label={`Rated ${rating} out of 5 stars`}>
      <div className="inline-flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`${starSize} ${
              star <= rounded
                ? 'text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(245,158,11,0.35)]'
                : 'text-slate-300 dark:text-slate-700 fill-transparent'
            }`}
          />
        ))}
      </div>
      {showNumeric && (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums font-medium">
          {Number.isInteger(rating) ? `${rating}/5` : rating.toFixed(1)}
        </span>
      )}
    </div>
  );
}

export function StarRatingPicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (rating: number) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const active = hovered ?? value;

  const labels: Record<number, string> = {
    1: 'Disappointing',
    2: 'Flawed',
    3: 'Solid Watch',
    4: 'Great Film',
    5: 'Masterpiece',
  };

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <div className="inline-flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(null)}
            onClick={() => onChange(star)}
            className="p-1.5 rounded-xl hover:bg-indigo-100 dark:hover:bg-[#16244D] transition-transform active:scale-95"
            aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
          >
            <Star
              className={`w-6 h-6 transition-colors ${
                star <= active
                  ? 'text-amber-400 fill-amber-400'
                  : 'text-slate-300 dark:text-slate-600 hover:text-amber-400/60'
              }`}
            />
          </button>
        ))}
      </div>
      <span className="font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums">
        {active}/5 · <span className="font-sans text-slate-500 dark:text-slate-400">{labels[active]}</span>
      </span>
    </div>
  );
}

export function FilmPosterImage({
  posterUrl,
  title,
  director,
  year,
  className = '',
}: {
  posterUrl?: string;
  title: string;
  director?: string;
  year?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!posterUrl || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-indigo-100 via-blue-50 to-slate-100 dark:from-[#121E44] dark:via-[#0B1228] dark:to-[#040713] border border-indigo-200 dark:border-sky-400/20 flex flex-col justify-between p-3 text-left select-none ${className}`}
      >
        <Clapperboard className="w-4 h-4 text-blue-600 dark:text-sky-400/80 shrink-0" />
        <div className="space-y-1">
          <p className="font-display text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug">
            {title}
          </p>
          {(director || year) && (
            <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {year ? `${year}` : ''}
              {year && director ? ' · ' : ''}
              {director || ''}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <img
      src={posterUrl}
      alt={title}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-slate-100 dark:bg-[#050914] ${className}`}
      loading="lazy"
    />
  );
}

export function ReviewSkeleton() {
  return (
    <div className="bobble-surface p-4 sm:p-5 space-y-4 animate-pulse">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-indigo-100 dark:bg-[#132048]" />
          <div className="space-y-2">
            <div className="h-3.5 w-36 bg-indigo-100 dark:bg-[#132048] rounded-full" />
            <div className="h-2.5 w-24 bg-indigo-50 dark:bg-[#132048]/70 rounded-full" />
          </div>
        </div>
        <div className="h-8 w-20 bg-indigo-100 dark:bg-[#132048] rounded-xl" />
      </div>
      <div className="flex gap-4">
        <div className="w-24 aspect-[3/4] bg-indigo-100 dark:bg-[#132048] rounded-xl shrink-0" />
        <div className="flex-1 space-y-2.5 pt-1">
          <div className="h-5 w-48 bg-indigo-100 dark:bg-[#132048] rounded-lg" />
          <div className="h-3 w-32 bg-indigo-50 dark:bg-[#132048]/70 rounded-lg" />
          <div className="h-3 w-full bg-indigo-100 dark:bg-[#132048] rounded-lg mt-3" />
          <div className="h-3 w-5/6 bg-indigo-50 dark:bg-[#132048]/70 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function ReviewTextWithTags({
  text,
  onTagClick,
}: {
  text: string;
  onTagClick: (tag: string) => void;
}) {
  const parts = text.split(/(#[a-zA-Z0-9_]+)/g);
  return (
    <p className="text-slate-700 dark:text-slate-200 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
      {parts.map((part, idx) =>
        part.startsWith('#') ? (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTagClick(part.slice(1).toLowerCase());
            }}
            className="text-blue-600 dark:text-sky-400 hover:text-indigo-500 dark:hover:text-sky-300 font-medium hover:underline transition-colors"
          >
            {part}
          </button>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </p>
  );
}
