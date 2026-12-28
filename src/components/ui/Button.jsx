import { cn } from '../../lib/utils.js';

const VARIANTS = {
  primary: 'bg-brand-purple text-white shadow-glow hover:-translate-y-px active:translate-y-px active:shadow-none',
  secondary: 'mv-surface hover:border-brand-purple',
  ghost: 'hover:bg-brand-purple/10',
  danger: 'bg-rose-600 text-white hover:bg-rose-500',
};
const SIZES = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2 text-sm', lg: 'px-6 py-3 text-base' };

export default function Button({
  as: Tag = 'button',
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className,
  children,
  ...props
}) {
  return (
    <Tag
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-full font-bold transition-all duration-200 active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {Icon && <Icon className="w-4 h-4" />}
      {children}
    </Tag>
  );
}
