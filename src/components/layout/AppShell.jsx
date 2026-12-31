import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import Sidebar from './Sidebar.jsx';
import TopBar from './TopBar.jsx';
import BottomNav from './BottomNav.jsx';
import ErrorBoundary from '../common/ErrorBoundary.jsx';
import WelcomeTour from '../common/WelcomeTour.jsx';
import Confetti from '../common/Confetti.jsx';
import { prefetchPages } from '../../lib/lazyPage.js';
import ReferralClaimer from '../common/ReferralClaimer.jsx';
import NewYearSparkles from '../common/NewYearSparkles.jsx';
import LevelWatcher from '../common/LevelWatcher.jsx';

export default function AppShell() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const t = setTimeout(prefetchPages, 1200);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen flex">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />
        <main className="flex-1 px-4 md:px-8 py-6 pb-28 lg:pb-10 max-w-6xl w-full mx-auto">
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<div className="py-16 text-center text-sm mv-muted" role="status">Loading…</div>}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <BottomNav />
      <WelcomeTour />
      <Confetti />
      <LevelWatcher />
      <NewYearSparkles />
      <ReferralClaimer />
    </div>
  );
}
