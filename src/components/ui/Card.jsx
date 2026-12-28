import { cn } from '../../lib/utils.js';

export default function Card({ as: Tag = 'div', hover = false, className, children, ...props }) {
  return (
    <Tag
      className={cn(
        'mv-surface rounded-3xl p-5 transition-all duration-200',
        hover && 'hover:-translate-y-0.5 hover:border-brand-purple hover:shadow-glow',
        className
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}
