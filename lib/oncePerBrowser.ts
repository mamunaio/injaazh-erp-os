const KEEP = 200;

/**
 * True for the first tab that asks about one of these ids, false for every other tab and after a refresh.
 * The tabs of a browser ask at about the same moment, so they wait for each other where the browser can do that.
 */
export async function claimOncePerBrowser(name: string, ids: string[]): Promise<boolean> {
  const key = `injaazh_once_${name}`;
  const claim = () => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      const had: string[] = Array.isArray(stored) ? stored : [];
      const fresh = ids.filter((id) => !had.includes(id));
      if (fresh.length) localStorage.setItem(key, JSON.stringify([...had, ...fresh].slice(-KEEP)));
      return fresh.length > 0;
    } catch {
      // Without storage every tab is on its own.
      return ids.length > 0;
    }
  };
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(key, claim);
  return claim();
}
