export const WHATIF_CATEGORIES = [
  { id: 'space', label: 'Space & Universe' },
  { id: 'science', label: 'Science & Biology' },
  { id: 'humans', label: 'Humans & Psychology' },
  { id: 'history', label: 'History & Civilizations' },
  { id: 'future', label: 'Future & Technology' },
  { id: 'earth', label: 'Earth & Nature' },
  { id: 'impossible', label: 'Impossible Scenarios' },
];

export const DISCOVERY_CATEGORIES = [
  'Science',
  'Technology',
  'Space',
  'Psychology',
  'History',
  'Nature',
  'General Knowledge',
  'Interesting Discoveries',
  'Fun & Entertainment',
];

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

// Content integrity labels used across the What If Universe.
export const CONTENT_TYPES = {
  fact: { label: 'Scientific fact', tone: 'emerald' },
  hypothesis: { label: 'Scientific hypothesis', tone: 'sky' },
  fiction: { label: 'Fictional imagination', tone: 'fuchsia' },
};

export const SOURCE_KINDS = {
  curated: 'Curated answer',
  community: 'Community answer',
  official: 'Official discovery',
};

export const levelFromXp = (xp) => Math.floor(Math.sqrt(xp / 100)) + 1;
export const xpForLevel = (level) => (level - 1) ** 2 * 100;
