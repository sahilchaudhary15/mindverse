import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell.jsx';
import { AdminRoute, ProtectedRoute } from './routes/ProtectedRoute.jsx';
import { isSupabaseConfigured } from './lib/supabaseClient.js';
import ConfigMissing from './pages/ConfigMissing.jsx';
import Create from './pages/Create.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import Guidelines from './pages/Guidelines.jsx';
import Feedback from './pages/Feedback.jsx';
import Help from './pages/Help.jsx';
import { PrivacyPolicy, TermsOfService } from './pages/Legal.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Messages from './pages/Messages.jsx';
import NotFound from './pages/NotFound.jsx';
import Notifications from './pages/Notifications.jsx';
import PostDetail from './pages/PostDetail.jsx';
import Profile from './pages/Profile.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Saved from './pages/Saved.jsx';
import Search from './pages/Search.jsx';
import Settings from './pages/Settings.jsx';
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import BrainArena from './pages/arena/BrainArena.jsx';
import QuizRunner from './pages/arena/QuizRunner.jsx';
import CommunityDetail, { CommunityRedirect } from './pages/communities/CommunityDetail.jsx';
import Communities from './pages/communities/Communities.jsx';
import Discovery from './pages/discovery/Discovery.jsx';
import DiscoveryDetail from './pages/discovery/DiscoveryDetail.jsx';
import MysteryDetail from './pages/mystery/MysteryDetail.jsx';
import MysteryZone from './pages/mystery/MysteryZone.jsx';
import MultiverseMap from './pages/whatif/MultiverseMap.jsx';
import PathPage from './pages/whatif/PathPage.jsx';
import ScenarioDetail from './pages/whatif/ScenarioDetail.jsx';
import AskHome from './pages/ask/AskHome.jsx';
import AskDetail from './pages/ask/AskDetail.jsx';
import WhatIfUniverse from './pages/whatif/WhatIfUniverse.jsx';

const guard = (el) => <ProtectedRoute>{el}</ProtectedRoute>;

export default function App() {
  if (!isSupabaseConfigured) return <ConfigMissing />;
  return (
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
  );
}
