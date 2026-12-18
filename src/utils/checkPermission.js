export function checkActionPermission(menuPaths, code, pathname = window.location.pathname) {
  const actions = menuPaths?.[pathname?.split(/[?#]/)[0]]?.actions;
  return Boolean(code && Array.isArray(actions) && actions.some((action) => action?.code === code));
}

// The root account has an empty user_id. The initial placeholder has no user_id.
export function getPageAccess(global, effects, pathname) {
  const { user, menuPaths, userStatus, menuStatus } = global || {};
  const userId = typeof user?.user_id === 'string' ? user.user_id || user.user_name || '' : '';
  const loading = effects?.['global/fetchUser'] || effects?.['global/fetchMenuTree'];
  const failed = !loading && (userStatus === 'failed' || menuStatus === 'failed');
  const ready = Boolean(
    !loading && userId && menuPaths && userStatus === 'ready' && menuStatus === 'ready'
  );
  const allowed = (code) => ready && !!pathname && checkActionPermission(menuPaths, code, pathname);
  return {
    ready,
    failed,
    userId,
    query: allowed('query'),
    view: allowed('view'),
    add: allowed('add'),
    edit: allowed('edit'),
    del: allowed('del'),
  };
}
