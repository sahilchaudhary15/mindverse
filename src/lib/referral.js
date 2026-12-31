// Invite links look like https://.../?ref=username. The code is kept until the new person signs in.
const KEY = 'mv_ref';
export function captureReferral() {
  try {
    const ref = new URLSearchParams(window.location.search).get('ref');
    if (ref && /^[a-zA-Z0-9_]{3,20}$/.test(ref)) localStorage.setItem(KEY, ref);
  } catch { /* ignore */ }
}
export const pendingReferral = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const clearReferral = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } };
