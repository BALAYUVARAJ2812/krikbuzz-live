import type { ReactNode } from 'react';

type BadgeVariant = 'live' | 'lime' | 'green' | 'danger' | 'amber' | 'neutral' | 'demo';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  live: 'border-[#FF5C68]/35 bg-[#FF5C68]/12 text-[#FF7A84]',
  lime: 'border-[#C7F464]/35 bg-[#C7F464]/12 text-[#C7F464]',
  green: 'border-[#39D98A]/35 bg-[#39D98A]/12 text-[#39D98A]',
  danger: 'border-[#FF5C68]/35 bg-[#FF5C68]/15 text-[#FF7A84]',
  amber: 'border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#FBBF24]',
  neutral: 'border-white/10 bg-white/[0.04] text-[#98A2B3]',
  demo: 'border-white/12 bg-white/[0.04] text-[#98A2B3]',
};

interface BadgeProps {
  variant?: BadgeVariant;
  pulseDot?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ variant = 'neutral', pulseDot = false, className = '', children }: BadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.08em] uppercase whitespace-nowrap ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {pulseDot ? (
        <span
          className={`h-1.5 w-1.5 rounded-full animate-live-pulse ${
            variant === 'live' || variant === 'danger' ? 'bg-[#FF5C68]' : 'bg-[#39D98A]'
          }`}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
