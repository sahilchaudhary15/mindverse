import Logo from './Logo.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import LanguagePicker from '../common/LanguagePicker.jsx';

export default function AuthLayout({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="fixed top-4 right-4 flex items-center gap-2">
        <LanguagePicker compact />
        <ThemeToggle />
      </div>
      <div className="w-full max-w-md animate-fade-up">
        <div className="flex justify-center mb-6">
          <Logo showTagline />
        </div>
        {children}
      </div>
    </div>
  );
}
