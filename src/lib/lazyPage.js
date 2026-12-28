import { lazy } from 'react';

/**
 * Loads a page only when it is first opened, so the app starts faster.
 * If a new version was deployed while the app was open, the old file may be gone:
 * reload once to pick up the new version instead of showing an error.
 */
export function lazyPage(loader, exportName = 'default') {
  return lazy(async () => {
    try {
      const mod = await loader();
      try { sessionStorage.removeItem('mv_chunk_reload'); } catch { /* ignore */ }
      return { default: exportName === 'default' ? mod.default : mod[exportName] };
    } catch (err) {
      let again = false;
      try { again = sessionStorage.getItem('mv_chunk_reload') === '1'; sessionStorage.setItem('mv_chunk_reload', '1'); } catch { /* ignore */ }
      if (!again) {
        window.location.reload();
        return new Promise(() => {});
      }
      throw err;
    }
  });
}
