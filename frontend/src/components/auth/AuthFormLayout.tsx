import type { ReactNode } from 'react';
import { BrandLogo } from '../layout/TopNav';
import { Badge } from '../ui/Badge';

interface AuthFormLayoutProps {
  title: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}

export function AuthFormLayout({ title, subtitle, footer, children }: AuthFormLayoutProps) {
  return (
    <div className="mx-auto grid max-w-4xl overflow-hidden rounded-3xl border border-white/[0.08] bg-[#101622] lg:grid-cols-[0.9fr_1.1fr] animate-fade-up">
      {/* Editorial Left Panel */}
      <div className="hidden flex-col justify-between border-r border-white/[0.08] bg-[#0B101A] p-8 kb-pitch-grid lg:flex">
        <div>
          <BrandLogo />
          <div className="mt-8">
            <Badge variant="demo">Auth UI Preview</Badge>
            <h2 className="mt-4 font-display text-2xl font-bold leading-snug text-[#F5F7FA]">
              Track every over. Compete on every prediction.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#98A2B3]">
              Authentication backend endpoints are scheduled after Phase 2. Forms below validate
              client-side without fabricating real login sessions.
            </p>
          </div>
        </div>

        <p className="text-xs text-[#667085]">
          Protected sessions & JWT auth wire in seamlessly during Phase 3.
        </p>
      </div>

      {/* Form Panel */}
      <div className="p-6 sm:p-8 lg:p-10">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#F5F7FA]">{title}</h1>
        <p className="mt-1.5 text-sm text-[#98A2B3]">{subtitle}</p>
        <div className="mt-6">{children}</div>
        <div className="mt-6 border-t border-white/[0.08] pt-5 text-center text-xs text-[#98A2B3]">
          {footer}
        </div>
      </div>
    </div>
  );
}
