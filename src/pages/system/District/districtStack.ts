const key = 'district.detail';

export function parseStack(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, '')).getAll(key).filter(Boolean);
}

export function stackHash(hash: string, ids: string[]) {
  // Leave unrelated anchors and their escaping alone.
  const parts = hash
    .replace(/^#/, '')
    .split('&')
    .filter((part) => part && !new URLSearchParams(part).has(key));
  for (const id of ids) parts.push(new URLSearchParams([[key, id]]).toString());
  return parts.length ? `#${parts.join('&')}` : '';
}

export type Animation = {
  ids: string[];
  phase: 'idle' | 'opening' | 'closing';
};

// Finish one transition before comparing against the latest URL again.
export function reconcile(current: Animation, target: string[]): Animation {
  const { ids, phase } = current;
  if (phase !== 'idle') return current;
  if (ids.some((id, index) => target[index] !== id)) return { ids, phase: 'closing' };
  if (target.length > ids.length) return { ids: target.slice(0, ids.length + 1), phase: 'opening' };
  return current;
}

export function finish(current: Animation, opened: boolean): Animation {
  if (opened && current.phase === 'opening') return { ids: current.ids, phase: 'idle' };
  if (!opened && current.phase === 'closing')
    return { ids: current.ids.slice(0, -1), phase: 'idle' };
  return current;
}
