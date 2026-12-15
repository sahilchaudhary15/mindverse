export default function PageHeader({ icon: Icon, title, subtitle, action }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4 mb-6 animate-fade-up">
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-1 rounded-xl bg-brand-gradient p-2.5 text-white shadow-glow">
            <Icon className="w-5 h-5" />
          </span>
        )}
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">{title}</h1>
          {subtitle && <p className="mv-muted mt-1 max-w-2xl">{subtitle}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}
