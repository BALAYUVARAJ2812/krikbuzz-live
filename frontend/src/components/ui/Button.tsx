import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#C7F464] text-[#080B12] font-semibold hover:bg-[#d4fa7d] active:scale-[0.98] focus-visible:ring-[#C7F464]/50',
  secondary:
    'bg-[#151D2B] text-[#F5F7FA] border border-white/10 hover:bg-[#1c2638] hover:border-white/20 active:scale-[0.98] focus-visible:ring-white/30',
  ghost:
    'bg-transparent text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-white/[0.06] active:scale-[0.98] focus-visible:ring-white/20',
  danger:
    'bg-[#FF5C68]/15 text-[#FF7A84] border border-[#FF5C68]/30 hover:bg-[#FF5C68]/25 active:scale-[0.98] focus-visible:ring-[#FF5C68]/40',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center font-medium transition-all duration-150 focus:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
