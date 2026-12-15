import { Fragment } from 'react';
import { Link } from 'react-router-dom';

const MENTION = /(^|[^A-Za-z0-9_])@([A-Za-z0-9_]{3,20})\b/g;

/** Plain text with @mentions turned into profile links. Everything else is rendered as text, never HTML. */
export default function RichText({ text, className }) {
  const parts = [];
  let last = 0;
  String(text ?? '').replace(MENTION, (m, lead, name, offset) => {
    const start = offset + lead.length;
    parts.push(text.slice(last, start));
    parts.push(
      <Link key={`${offset}-${name}`} to={`/u/${name}`} className="text-brand-purple font-medium hover:underline">
        @{name}
      </Link>
    );
    last = start + name.length + 1;
    return m;
  });
  parts.push(String(text ?? '').slice(last));
  return (
    <span className={className}>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </span>
  );
}
