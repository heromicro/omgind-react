import type { history } from '@umijs/max';

export type DrawerEntry = { key: string; id: string };
type Options = {
  keys: readonly string[];
  aliases?: Record<string, string>;
  maxDepth: number;
};

const marker = 'omgind.urlDrawer.parent';

export function createDrawerNavigation(getHistory: () => typeof history, options: Options) {
  const { keys, aliases = {}, maxDepth } = options;
  if (!Number.isSafeInteger(maxDepth) || maxDepth < 1) throw new RangeError('Invalid maxDepth');

  function supportedKey(name: string) {
    const key = Object.hasOwn(aliases, name) ? aliases[name] : name;
    return keys.includes(key) ? key : undefined;
  }

  function getDrawerStack(hash = getHistory().location.hash) {
    const stack: DrawerEntry[] = [];
    for (const [name, id] of new URLSearchParams(hash.replace(/^#/, ''))) {
      const key = supportedKey(name);
      if (key && id) stack.push({ key, id });
      if (stack.length === maxDepth) break;
    }
    return stack;
  }

  function stackHash(hash: string, stack: DrawerEntry[]) {
    const parts = hash
      .replace(/^#/, '')
      .split('&')
      .filter((part) => part && !supportedKey(new URLSearchParams(part).keys().next().value));
    stack.slice(0, maxDepth).forEach(({ key, id }) => {
      if (keys.includes(key) && id)
        parts.push(new URLSearchParams([[key, id]]).toString().replace(/%3A/g, ':'));
    });
    return parts.length ? `#${parts.join('&')}` : '';
  }

  function destination(stack: DrawerEntry[]) {
    const { pathname, search, hash } = getHistory().location;
    return { pathname, search, hash: stackHash(hash, stack) };
  }

  function parentUrl(stack: DrawerEntry[]) {
    const { pathname, search, hash } = destination(stack.slice(0, -1));
    return pathname + search + hash;
  }

  function hasParent(stack: DrawerEntry[]) {
    const state = getHistory().location.state as Record<string, unknown>;
    return state?.[marker] === parentUrl(stack);
  }

  function push(stack: DrawerEntry[]) {
    const router = getHistory();
    const state = router.location.state as Record<string, unknown>;
    router.push(destination(stack), { ...state, [marker]: parentUrl(stack) });
  }

  function seedDrawerHistory() {
    const stack = getDrawerStack();
    if (!stack.length || hasParent(stack)) return;
    const router = getHistory();
    router.replace(destination([]), router.location.state);
    stack.forEach((_, index) => push(stack.slice(0, index + 1)));
  }

  function openDrawer(key: string, id: string) {
    const stack = getDrawerStack();
    if (!keys.includes(key) || !id || stack.length >= maxDepth) return;
    if (!stack.some((entry) => entry.key === key && entry.id === id)) push([...stack, { key, id }]);
  }

  function clearDrawers() {
    const router = getHistory();
    const target = destination([]);
    if (target.hash === router.location.hash) return;
    const state = { ...(router.location.state as Record<string, unknown>) };
    delete state[marker];
    router.replace(target, state);
  }

  function closeDrawer() {
    const stack = getDrawerStack();
    if (!stack.length) return;
    const router = getHistory();
    if (hasParent(stack)) router.back();
    else router.replace(destination(stack.slice(0, -1)), router.location.state);
  }

  return { getDrawerStack, stackHash, seedDrawerHistory, openDrawer, closeDrawer, clearDrawers };
}
