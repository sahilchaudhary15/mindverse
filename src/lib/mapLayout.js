// Pure layout maths for the Multiverse Map (kept apart from React so it can be unit tested).
export const W = 720;
export const H = 560;
export const CX = W / 2;
export const CY = H / 2;
const polar = (r, i, n, offset = -Math.PI / 2) => {
  const a = offset + (i / Math.max(n, 1)) * Math.PI * 2;
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
};

/** Pure layout: overview puts every scenario on one ring; focus view centres one and rings its neighbours. */
export function computeLayout(nodes, edges, focusId) {
  const pos = new Map();
  const sorted = [...nodes].sort(
    (a, b) => a.category.localeCompare(b.category) || a.title.localeCompare(b.title)
  );
  if (!focusId || !nodes.some((n) => n.id === focusId)) {
    sorted.forEach((n, i) => pos.set(n.id, polar(Math.min(220, 120 + sorted.length * 12), i, sorted.length)));
    return pos;
  }
  const near = new Set();
  for (const [a, b] of edges) {
    if (a === focusId) near.add(b);
    if (b === focusId) near.add(a);
  }
  const ring1 = sorted.filter((n) => near.has(n.id));
  const ring2 = sorted.filter((n) => n.id !== focusId && !near.has(n.id));
  pos.set(focusId, { x: CX, y: CY });
  ring1.forEach((n, i) => pos.set(n.id, polar(150, i, ring1.length)));
  ring2.forEach((n, i) => pos.set(n.id, polar(240, i, ring2.length, -Math.PI / 2 + 0.3)));
  return pos;
}

