// New Year 2027 limited event. Everything keyed off these dates switches itself on and off, no deploy needed.
// All times are India time (UTC+5:30).
export const NY_START = new Date('2026-12-30T00:00:00+05:30').getTime();
export const NY_MIDNIGHT = new Date('2027-01-01T00:00:00+05:30').getTime();
export const NY_END = new Date('2027-01-07T00:00:00+05:30').getTime();

export const isNewYearEvent = (now = Date.now()) => now >= NY_START && now < NY_END;
export const isBeforeNewYear = (now = Date.now()) => now < NY_MIDNIGHT;

export function countdownParts(now = Date.now()) {
  const left = Math.max(0, NY_MIDNIGHT - now);
  return {
    days: Math.floor(left / 86400000),
    hours: Math.floor((left % 86400000) / 3600000),
    minutes: Math.floor((left % 3600000) / 60000),
    seconds: Math.floor((left % 60000) / 1000),
  };
}

// Festive colours. On while the event runs, unless the person turned it off. Never survives the event.
const KEY = 'mv_ny_theme';
export const nyThemeWanted = () => {
  try { return localStorage.getItem(KEY) !== '0'; } catch { return true; }
};
export function applyNyTheme() {
  document.documentElement.classList.toggle('ny', isNewYearEvent() && nyThemeWanted());
}
export function setNyTheme(on) {
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* ignore */ }
  applyNyTheme();
}
