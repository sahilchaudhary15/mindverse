// Just Ask categories: each one matches a part of the app, so a question lands where it belongs.
export const ASK_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'science', label: 'Science' },
  { id: 'space', label: 'Space' },
  { id: 'history', label: 'History' },
  { id: 'tech', label: 'Tech' },
  { id: 'mystery', label: 'Mystery' },
  { id: 'games', label: 'Games and quizzes' },
  { id: 'whatif', label: 'What if…' },
  { id: 'fun', label: 'Fun' },
  { id: 'app', label: 'About MINDVERSE' },
];
export const askCategoryName = (id) => ASK_CATEGORIES.find((c) => c.id === id)?.label || 'General';
