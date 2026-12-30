import {
  Home, Search, HelpCircle, Puzzle, Brain, PlusSquare, User, Bell, Bookmark, Shield, Users, MessageSquare, Settings, BookOpen, MessageSquareHeart, CircleHelp, Target,
} from 'lucide-react';

export const MAIN_NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/discovery', label: 'Discovery', icon: Search },
  { to: '/ask', label: 'Just Ask', short: 'Ask', icon: HelpCircle },
  { to: '/mysteries', label: 'Mystery Zone', short: 'Mystery', icon: Puzzle },
  { to: '/brain-arena', label: 'Brain Arena', short: 'Arena', icon: Brain },
  { to: '/communities', label: 'Communities', short: 'Groups', icon: Users },
];

export const SECONDARY_NAV = [
  { to: '/messages', label: 'Messages', icon: MessageSquare, badge: 'messages' },
  { to: '/missions', label: 'Daily missions', icon: Target },
  { to: '/create', label: 'Create', icon: PlusSquare },
  { to: '/notifications', label: 'Notifications', icon: Bell, badge: 'notifications' },
  { to: '/saved', label: 'Saved', icon: Bookmark },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Privacy & settings', icon: Settings },
  { to: '/help', label: 'How it works', icon: CircleHelp },
  { to: '/guidelines', label: 'Guidelines', icon: BookOpen },
  { to: '/feedback', label: 'Send feedback', icon: MessageSquareHeart },
];

export const ADMIN_NAV = { to: '/admin', label: 'Admin', icon: Shield };

// Phone bottom bar: five destinations (Messages included, so it is always in view) and a "More" sheet for the rest.
const MESSAGES_NAV = SECONDARY_NAV.find((i) => i.to === '/messages');
export const MOBILE_PRIMARY = [MAIN_NAV[0], MAIN_NAV[1], MAIN_NAV[2], MAIN_NAV[5], MESSAGES_NAV];
export const MOBILE_MORE = [MAIN_NAV[3], MAIN_NAV[4], ...SECONDARY_NAV.filter((i) => i.to !== '/messages')];
