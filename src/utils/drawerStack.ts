import type { DrawerEntry } from './urlDrawer';

type Identity = string | DrawerEntry;
export type Animation<T extends Identity = string> = {
  ids: T[];
  phase: 'idle' | 'opening' | 'closing';
};

function matches(a: Identity, b?: Identity) {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.key === b?.key && a.id === b.id;
}

// Finish one transition before comparing against the latest URL again.
export function reconcile<T extends Identity>(current: Animation<T>, target: T[]): Animation<T> {
  const { ids, phase } = current;
  if (phase !== 'idle') return current;
  if (ids.some((id, index) => !matches(id, target[index]))) return { ids, phase: 'closing' };
  if (target.length > ids.length) return { ids: target.slice(0, ids.length + 1), phase: 'opening' };
  return current;
}

export function finish<T extends Identity>(current: Animation<T>, opened: boolean): Animation<T> {
  if (opened && current.phase === 'opening') return { ids: current.ids, phase: 'idle' };
  if (!opened && current.phase === 'closing')
    return { ids: current.ids.slice(0, -1), phase: 'idle' };
  return current;
}
