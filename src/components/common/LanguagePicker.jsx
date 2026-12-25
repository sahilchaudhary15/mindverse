import { Languages } from 'lucide-react';
import { useLanguage } from '../../i18n/LanguageContext.jsx';

// compact = small icon + select for tight places (top bar, login page)
export default function LanguagePicker({ compact = false, className = '' }) {
  const { lang, setLang, languages } = useLanguage();
  return (
    <label className={`mv-surface rounded-xl inline-flex items-center gap-2 ${compact ? 'px-2.5 py-2' : 'px-3 py-2.5'} ${className}`}>
      <Languages className="w-4 h-4 text-brand-purple shrink-0" aria-hidden="true" />
      <select
        data-no-translate
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        aria-label="Language"
        className="bg-transparent text-sm outline-none max-w-[9.5rem]"
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code} className="text-black">
            {l.native}
          </option>
        ))}
      </select>
    </label>
  );
}
