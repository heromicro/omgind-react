import * as signinService from '@/services/signin.svc';
import store, { storeKeys } from '@/utils/store';

function hasFlattenedMenus(menus) {
  return menus.some((menu) => menu.level > 1 && !menu.parent_id);
}

function buildMenuTree(menus) {
  const nodes = new Map();

  function collect(items, nestedParentId) {
    for (const { children, ...item } of items) {
      const parentId = nestedParentId || item.parent_id || item.parent_path?.split('/').pop();
      nodes.set(item.id, { item, parentId });
      if (children?.length) collect(children, item.id);
    }
  }

  collect(menus);
  const roots = [];
  for (const { item, parentId } of nodes.values()) {
    const parent = nodes.get(parentId);
    const ancestors = new Set([item.id]);
    let ancestor = parent;
    while (ancestor && !ancestors.has(ancestor.item.id)) {
      ancestors.add(ancestor.item.id);
      ancestor = nodes.get(ancestor.parentId);
    }

    if (!parent || ancestor) {
      roots.push(item);
    } else {
      parent.item.children ??= [];
      parent.item.children.push(item);
    }
  }
  return roots;
}

export default {
  namespace: 'global',

  state: {
    title: '权限管理脚手架',
    copyRight: 'mit',
    defaultURL: '/dashboard',
    collapsed: false,
    openKeys: [],
    selectedKeys: [],
    userStatus: 'idle',
    menuStatus: 'idle',
    user: {
      user_name: 'admin',
      real_name: '管理员',
      role_names: [],
    },
    menuPaths: {},
    menuMap: {},
    menus: [],
  },

  effects: {
    *menuEvent({ pathname }, { put, select }) {
      let p = pathname;
      if (p === '/') {
        p = yield select((state) => state.global.defaultURL);
      }

      const menuPaths = yield select((state) => state.global.menuPaths);
      const item = menuPaths[p];
      if (!item) {
        return;
      }

      if (item.parent_path && item.parent_path !== '') {
        yield put({
          type: 'changeOpenKeys',
          payload: item.parent_path.split('/'),
        });
      }

      yield put({
        type: 'changeSelectedKeys',
        payload: [item.id],
      });
    },
    fetchUser: [
      function* fetchUser(_, { call, put }) {
        yield put({ type: 'accessStatus', payload: { userStatus: 'loading', menuStatus: 'idle' } });
        try {
          // The menu cache key is shared across accounts.
          store.remove(storeKeys.MenuCache);
          const { code, burden } = yield call(signinService.getCurrentUser);
          if (
            code === 0 &&
            typeof burden?.user_id === 'string' &&
            (burden.user_id || burden.user_name)
          ) {
            yield put({ type: 'saveUser', payload: burden });
            return;
          }
        } catch {
          // Transport errors are reported by the request layer.
        }
        yield put({ type: 'accessStatus', payload: { userStatus: 'failed' } });
      },
      { type: 'takeLatest' },
    ],
    fetchMenuTree: [
      function* fetchMenuTree({ pathname }, { call, put }) {
        yield put({ type: 'accessStatus', payload: { menuStatus: 'loading' } });
        try {
          store.remove('admin-current-user-menu');
          const skey = storeKeys.MenuCache;
          let list = store.getExpirableItem(skey);
          if (list && hasFlattenedMenus(list)) {
            store.remove(skey);
            list = null;
          }
          if (!list) {
            const response = yield call(signinService.queryMenuTree);

            const { code, burden } = response;
            if (code !== 0 || !Array.isArray(burden?.list))
              throw new Error('Invalid menu response');
            list = burden.list;
            if (!hasFlattenedMenus(list)) store.setExpirableItem(skey, list, 10);
          }

          const menuData = buildMenuTree(list || []);
          yield put({
            type: 'saveMenus',
            payload: menuData,
          });

          const menuPaths = {};
          const menuMap = {};
          const fillData = (data) => {
            for (let i = 0; i < data.length; i += 1) {
              menuMap[data[i].id] = data[i];
              if (data[i].router !== '') {
                menuPaths[data[i].router] = data[i];
              }
              if (data[i].children && data[i].children.length > 0) {
                fillData(data[i].children);
              }
            }
          };
          fillData(menuData);

          yield [
            put({
              type: 'saveMenuPaths',
              payload: menuPaths,
            }),
            put({
              type: 'saveMenuMap',
              payload: menuMap,
            }),
            put({
              type: 'menuEvent',
              pathname,
            }),
          ];
        } catch {
          yield put({ type: 'accessStatus', payload: { menuStatus: 'failed' } });
        }
      },
      { type: 'takeLatest' },
    ],
  },

  reducers: {
    accessStatus(state, { payload }) {
      return { ...state, ...payload };
    },
    changeLayoutCollapsed(state, { payload }) {
      return {
        ...state,
        collapsed: payload,
      };
    },
    changeOpenKeys(state, { payload }) {
      return {
        ...state,
        openKeys: payload,
      };
    },
    changeSelectedKeys(state, { payload }) {
      return {
        ...state,
        selectedKeys: payload,
      };
    },
    saveUser(state, { payload }) {
      return { ...state, userStatus: 'ready', user: payload };
    },
    saveMenuPaths(state, { payload }) {
      return { ...state, menuStatus: 'ready', menuPaths: payload };
    },
    saveMenuMap(state, { payload }) {
      return { ...state, menuMap: payload };
    },
    saveMenus(state, { payload }) {
      return { ...state, menus: payload };
    },
  },
  subscriptions: {
    setup({ dispatch, history }) {
      history.listen(({ location: { pathname } }) => {
        dispatch({
          type: 'menuEvent',
          pathname,
        });
      });
    },
  },
};
