import { history } from '@umijs/max';
import { parseStack, stackHash } from './districtStack';

function destination(ids: string[]) {
  const { pathname, search, hash } = history.location;
  return { pathname, search, hash: stackHash(hash, ids) };
}

function signature(ids: string[]) {
  const { pathname, search, hash } = destination(ids);
  return pathname + search + hash;
}

function pushLevel(ids: string[]) {
  const state = history.location.state as Record<string, unknown>;
  history.push(destination(ids), { ...state, districtPrevious: signature(ids.slice(0, -1)) });
}

function hasParentEntry(ids: string[]) {
  const state = history.location.state as { districtPrevious?: string };
  return state?.districtPrevious === signature(ids.slice(0, -1));
}

export function seedHistory() {
  // Read the live location so a second StrictMode effect sees the marker.
  const ids = parseStack(history.location.hash);
  if (!ids.length || hasParentEntry(ids)) return;
  history.replace(destination([]), history.location.state);
  for (let depth = 1; depth <= ids.length; depth += 1) pushLevel(ids.slice(0, depth));
}

export function openDistrict(id: string) {
  const ids = parseStack(history.location.hash);
  if (id && !ids.includes(id)) pushLevel([...ids, id]);
}

export function closeDistrict() {
  const ids = parseStack(history.location.hash);
  if (!ids.length) return;
  if (hasParentEntry(ids)) history.back();
  else history.replace(destination(ids.slice(0, -1)), history.location.state);
}
