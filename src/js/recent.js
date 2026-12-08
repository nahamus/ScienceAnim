// Simulations this browser opened recently, and the story chapter each was on, for the landing page's
// "Continue where you left off" row. Kept in localStorage only: nothing leaves the device.

const KEY = 'sa-recent';
const MAX = 8;

function read() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((v) => v && typeof v.id === 'string') : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the row just won't appear */
  }
}

/** Most recent first: { id, ch (0-based chapter), of (chapters in the story, 0 if none), t (ms) }. */
export function recentVisits() {
  return read();
}

/** Note that simulation `id` is on chapter `ch` of `of`; it moves to the front. */
export function recordVisit(id, ch, of) {
  const list = read().filter((v) => v.id !== id);
  list.unshift({ id, ch: Math.max(0, ch | 0), of: Math.max(0, of | 0), t: Date.now() });
  write(list.slice(0, MAX));
}

export function clearVisits() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
