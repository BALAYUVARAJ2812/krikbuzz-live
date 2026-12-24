import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-[#101622]/60 px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#151D2B] text-[#98A2B3]">
        {icon}
      </div>
      <h3 className="mt-4 font-display text-base font-semibold text-[#F5F7FA]">{title}</h3>
      <p className="mt-1.5 max-w-sm text-sm text-[#98A2B3]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
