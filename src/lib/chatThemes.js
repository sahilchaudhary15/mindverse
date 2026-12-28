// Chat themes. Each user picks their own; only they see it. Values feed CSS variables on the message area.
const mk = (id, label, bg, text, mine, mineText, theirs, theirsText, border) => ({
  id, label,
  vars: { '--ct-bg': bg, '--ct-text': text, '--ct-mine': mine, '--ct-mine-text': mineText, '--ct-theirs': theirs, '--ct-theirs-text': theirsText, '--ct-theirs-border': border },
});

export const CHAT_THEMES = [
  mk('paper', 'Warm paper', '#fdf6ec', '#33261b', '#e25a2e', '#ffffff', '#fffdf8', '#33261b', '#ecd8bd'),
  mk('midnight', 'Midnight', '#1d1916', '#f7ede1', '#fa7e4e', '#1d1916', '#332c26', '#f7ede1', '#473d35'),
  mk('ocean', 'Ocean', '#e3f2f7', '#0c3b4a', '#1d8aa8', '#ffffff', '#ffffff', '#0c3b4a', '#bfe0ea'),
  mk('forest', 'Forest', '#e8f0e2', '#1f3a1c', '#3f7d3a', '#ffffff', '#ffffff', '#1f3a1c', '#c9dcc0'),
  mk('sunset', 'Sunset', '#fde8e1', '#5a2230', '#d6456b', '#ffffff', '#ffffff', '#5a2230', '#f5c6cc'),
  mk('grape', 'Grape night', '#221a33', '#efe8ff', '#9b7bff', '#1a1229', '#352a4d', '#efe8ff', '#4a3d68'),
];

export const DEFAULT_CHAT_THEME = 'paper';
export const getChatTheme = (id) => CHAT_THEMES.find((t) => t.id === id) || CHAT_THEMES[0];
