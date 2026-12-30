import { Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { lazyPage } from './lib/lazyPage.js';
import AppShell from './components/layout/AppShell.jsx';
import { AdminRoute, ProtectedRoute } from './routes/ProtectedRoute.jsx';
import { isSupabaseConfigured } from './lib/supabaseClient.js';
import ConfigMissing from './pages/ConfigMissing.jsx';
const Create = lazyPage(() => import('./pages/Create.jsx'));
const ForgotPassword = lazyPage(() => import('./pages/ForgotPassword.jsx'));
const Guidelines = lazyPage(() => import('./pages/Guidelines.jsx'));
const Feedback = lazyPage(() => import('./pages/Feedback.jsx'));
const Help = lazyPage(() => import('./pages/Help.jsx'));
const PrivacyPolicy = lazyPage(() => import('./pages/Legal.jsx'), 'PrivacyPolicy');
const TermsOfService = lazyPage(() => import('./pages/Legal.jsx'), 'TermsOfService');
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
const Messages = lazyPage(() => import('./pages/Messages.jsx'));
import NotFound from './pages/NotFound.jsx';
const Notifications = lazyPage(() => import('./pages/Notifications.jsx'));
const PostDetail = lazyPage(() => import('./pages/PostDetail.jsx'));
const Profile = lazyPage(() => import('./pages/Profile.jsx'));
const ResetPassword = lazyPage(() => import('./pages/ResetPassword.jsx'));
const Saved = lazyPage(() => import('./pages/Saved.jsx'));
const Search = lazyPage(() => import('./pages/Search.jsx'));
const Settings = lazyPage(() => import('./pages/Settings.jsx'));
const AdminDashboard = lazyPage(() => import('./pages/admin/AdminDashboard.jsx'));
const BrainArena = lazyPage(() => import('./pages/arena/BrainArena.jsx'));
const QuizRunner = lazyPage(() => import('./pages/arena/QuizRunner.jsx'));
const CommunityDetail = lazyPage(() => import('./pages/communities/CommunityDetail.jsx'));
const CommunityRedirect = lazyPage(() => import('./pages/communities/CommunityDetail.jsx'), 'CommunityRedirect');
const Communities = lazyPage(() => import('./pages/communities/Communities.jsx'));
const Discovery = lazyPage(() => import('./pages/discovery/Discovery.jsx'));
const DiscoveryDetail = lazyPage(() => import('./pages/discovery/DiscoveryDetail.jsx'));
const Missions = lazyPage(() => import('./pages/Missions.jsx'));
const MysteryDetail = lazyPage(() => import('./pages/mystery/MysteryDetail.jsx'));
const MysteryZone = lazyPage(() => import('./pages/mystery/MysteryZone.jsx'));
const MultiverseMap = lazyPage(() => import('./pages/whatif/MultiverseMap.jsx'));
const PathPage = lazyPage(() => import('./pages/whatif/PathPage.jsx'));
const ScenarioDetail = lazyPage(() => import('./pages/whatif/ScenarioDetail.jsx'));
const AskHome = lazyPage(() => import('./pages/ask/AskHome.jsx'));
const AskDetail = lazyPage(() => import('./pages/ask/AskDetail.jsx'));
const WhatIfUniverse = lazyPage(() => import('./pages/whatif/WhatIfUniverse.jsx'));

const guard = (el) => <ProtectedRoute>{el}</ProtectedRoute>;

export default function App() {
  if (!isSupabaseConfigured) return <ConfigMissing />;
  return (
    <Suspense fallback={null}>
    <Routes>
      <Route path="/login" element={<Login mode="login" />} />
      <Route path="/signup" element={<Login mode="signup" />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route element={<AppShell />}>
        <Route index element={<Home />} />

        <Route path="discovery" element={<Discovery />} />
        <Route path="discovery/:slug" element={<DiscoveryDetail />} />

        <Route path="ask" element={<AskHome />} />
        <Route path="ask/:id" element={<AskDetail />} />
        <Route path="what-if" element={<WhatIfUniverse />} />
        <Route path="what-if/map" element={<MultiverseMap />} />
        <Route path="what-if/:slug" element={<ScenarioDetail />} />
        <Route path="what-if/:slug/path/:branchId" element={<PathPage />} />

        <Route path="missions" element={<Missions />} />
        <Route path="mysteries" element={<MysteryZone />} />
        <Route path="mysteries/:id" element={<MysteryDetail />} />

        <Route path="brain-arena" element={<BrainArena />} />
        <Route path="brain-arena/:id" element={<QuizRunner />} />

        <Route path="communities" element={<Communities />} />
        <Route path="communities/id/:id" element={<CommunityRedirect />} />
        <Route path="communities/:slug" element={<CommunityDetail />} />

        <Route path="search" element={<Search />} />
        <Route path="guidelines" element={<Guidelines />} />
        <Route path="help" element={<Help />} />
        <Route path="feedback" element={guard(<Feedback />)} />
        <Route path="privacy" element={<PrivacyPolicy />} />
        <Route path="terms" element={<TermsOfService />} />
        <Route path="messages" element={guard(<Messages />)} />
        <Route path="settings" element={guard(<Settings />)} />

        <Route path="post/:id" element={<PostDetail />} />
        <Route path="create" element={guard(<Create />)} />
        <Route path="notifications" element={guard(<Notifications />)} />
        <Route path="saved" element={guard(<Saved />)} />
        <Route path="profile" element={guard(<Profile />)} />
        <Route path="u/:username" element={<Profile />} />
        <Route
          path="admin/*"
          element={
            <AdminRoute>
              <AdminDashboard />
            </AdminRoute>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
