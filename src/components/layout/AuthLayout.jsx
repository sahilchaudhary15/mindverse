import Logo from './Logo.jsx';
import LanguagePicker from '../common/LanguagePicker.jsx';

/**
 * Login, signup and password screens: always the dark, playful look.
 * `line1` and `line2` are the two big greeting lines (the second one is in the accent colour).
 */
export default function AuthLayout({ children, line1 = 'Hey,', line2 = 'welcome back!' }) {
  return (
    <div className="dark min-h-screen bg-[color:var(--bg)] text-[color:var(--text)] flex justify-center">
      <div className="w-full max-w-md animate-fade-up">
        <div className="flex items-center justify-between px-5 pt-4">
          <Logo />
          <LanguagePicker compact />
        </div>
        <svg viewBox="0 0 320 170" className="w-full" role="img" aria-label="Playful shapes">
          <circle cx="258" cy="50" r="34" fill="rgb(var(--brand-1))" />
          <circle cx="292" cy="124" r="18" fill="rgb(var(--brand-3))" />
          <rect x="196" y="100" width="40" height="40" rx="12" fill="var(--surface-2)" stroke="var(--border)" strokeWidth="2" transform="rotate(14 216 120)" />
          <path d="M24 146 q16 -26 32 0 t32 0 t32 0" fill="none" stroke="rgb(var(--brand-3))" strokeWidth="6" strokeLinecap="round" />
          <path d="M232 18 l5 12 13 1 -10 8 3 13 -11 -7 -11 7 3 -13 -10 -8 13 -1z" fill="#ffd166" />
          <text x="24" y="62" fontSize="30" fontWeight="800" fill="var(--text)" fontFamily="Bricolage Grotesque, Nunito, sans-serif">{line1}</text>
          <text x="24" y="98" fontSize="30" fontWeight="800" fill="rgb(var(--brand-1))" fontFamily="Bricolage Grotesque, Nunito, sans-serif">{line2}</text>
        </svg>
        <div className="px-5 pb-10">{children}</div>
      </div>
    </div>
  );
}
