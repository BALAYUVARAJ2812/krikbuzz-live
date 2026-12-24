import type { ReactNode } from 'react';

export interface StatusCardProps {
  title: string;
  description: string;
  icon: ReactNode;
  badge?: string;
  badgeTone?: 'emerald' | 'amber' | 'slate';
  children?: ReactNode;
}

const badgeStyles: Record<NonNullable<StatusCardProps['badgeTone']>, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  slate: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
};

export function StatusCard({
  title,
  description,
  icon,
  badge,
  badgeTone = 'slate',
  children,
}: StatusCardProps) {
  return (
    <article className="group rounded-2xl border border-slate-800/80 bg-[#0d1623]/90 p-5 transition-colors hover:border-slate-700/90">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700/70 bg-[#121f31] text-emerald-400">
          {icon}
        </div>
        {badge ? (
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase ${badgeStyles[badgeTone]}`}
          >
            {badge}
          </span>
        ) : null}
      </div>
      <h3 className="mt-4 font-display text-base font-semibold text-white">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{description}</p>
      {children ? <div className="mt-4">{children}</div> : null}
    </article>
  );
}
