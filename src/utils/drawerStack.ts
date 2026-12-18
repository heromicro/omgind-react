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
