export type ViewportPref = { x: number; y: number; zoom: number };

export function viewportKey(userId: string, treeId: string) {
  return `origenes:viewport:${userId}:${treeId}`;
}

export function loadViewport(userId: string, treeId: string): ViewportPref | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(viewportKey(userId, treeId));
    if (!raw) return null;
    return JSON.parse(raw) as ViewportPref;
  } catch {
    return null;
  }
}

export function saveViewport(userId: string, treeId: string, vp: ViewportPref) {
  if (typeof window === "undefined") return;
  localStorage.setItem(viewportKey(userId, treeId), JSON.stringify(vp));
}
