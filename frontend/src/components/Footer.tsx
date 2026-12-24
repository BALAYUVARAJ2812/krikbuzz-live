import { frontendEnv } from '../config/env';

export function Footer() {
  return (
    <footer className="border-t border-slate-800/70 bg-[#070d14]/70">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 pb-24 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 md:pb-5">
        <p>
          <span className="font-medium text-slate-300">{frontendEnv.appName}</span> · Platform Foundation
        </p>
        <p>Real-time match centre architecture · Phase 1 complete</p>
      </div>
    </footer>
  );
}
