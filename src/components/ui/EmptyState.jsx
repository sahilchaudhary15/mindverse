export default function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="mv-surface rounded-2xl p-10 text-center">
      {Icon && <Icon className="w-10 h-10 mx-auto mb-3 text-brand-purple" />}
      <h3 className="font-semibold mb-1">{title}</h3>
      {text && <p className="text-sm mv-muted mb-4">{text}</p>}
      {action}
    </div>
  );
}
