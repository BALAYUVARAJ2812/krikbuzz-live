interface TeamCrestProps {
  code: string;
  accentHex: string;
  secondaryHex?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_MAP = {
  sm: 'h-8 w-8 text-[10px] rounded-lg',
  md: 'h-10 w-10 text-xs rounded-xl',
  lg: 'h-13 w-13 text-sm rounded-2xl',
};

export function TeamCrest({ code, accentHex, secondaryHex, size = 'md' }: TeamCrestProps) {
  const glowColor = secondaryHex ?? accentHex;
  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-white/12 bg-[#101622] font-display font-bold tracking-wider text-[#F5F7FA] select-none ${SIZE_MAP[size]}`}
      style={{
        boxShadow: `inset 0 0 0 1px ${accentHex}40`,
      }}
      aria-hidden="true"
    >
      <span
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: `linear-gradient(90deg, ${accentHex}, ${glowColor})` }}
      />
      <span className="relative z-10">{code.slice(0, 3)}</span>
    </div>
  );
}
