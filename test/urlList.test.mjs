import { createMemoryHistory } from 'history';
import isEqual from 'lodash/isEqual.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import React from 'react';
import ts from 'typescript';
import { reconcile } from '../src/utils/drawerStack.ts';
import * as drawers from '../src/utils/urlDrawer.ts';
import * as pagination from '../src/utils/urlPagination.ts';

const pathname = '/system/district';
const history = createMemoryHistory();
const umi = { history, useLocation: () => history.location, connect: () => (page) => page };

// Exercise the real class lifecycle and Dva generators without starting Umi.
function load(fileName, imports = {}) {
  const source = readFileSync(new URL('../src/' + fileName, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    fileName,
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const exports = {};
  compileFunction(outputText, ['exports', 'require', 'window'])(
    exports,
    (name) => imports[name] ?? {},
    { location: { pathname: '/legacy' } }
  );
  return exports;
}

const url = load('utils/urlList.ts', {
  '@umijs/max': umi,
  './urlDrawer': drawers,
  './urlPagination': pagination,
});
const district = load('pages/system/District/districtUrl.ts', {
  '@umijs/max': umi,
  '@/utils/urlDrawer': drawers,
  '@/utils/urlList': url,
});
const permissions = load('utils/checkPermission.js');
const model = load('models/sysdistrict.md.js').default;
const Details = () => null;
const route = load('pages/system/District/DistrictList.tsx', {
  react: React,
  '@umijs/max': umi,
  'lodash/isEqual': isEqual,
  '@/utils/checkPermission': permissions,
  '@/utils/urlutil': { makeupSortKey: () => ({}) },
  '@/utils/urlList': url,
  './districtUrl': district,
  './DistrictDetail': Details,
}).default;

test('shared defaults stay independent of custom pagination, keys, depth and District aliases', () => {
  history.replace(pathname);
  assert.deepEqual(url.pageSizes, [10, 20, 50, 100]);
  assert.deepEqual(url.readPagination(), { current: 1, pageSize: 10, needsCorrection: false });
  const custom = pagination.createPagination(() => history, {
    current: 1,
    pageSize: 25,
    pageSizeOptions: [25],
  });
  const edit = drawers.createDrawerNavigation(() => history, { keys: ['edit'], maxDepth: 1 });
  assert.equal(custom.readPagination().pageSize, 25);
  url.setPagination({ current: 5, pageSize: 10 });
  edit.openDrawer('edit', '123');
  edit.openDrawer('edit', '456');
  for (let id = 1; id <= 9; id++) url.openDrawer('detail', 'gn:' + id);
  assert.equal(url.getDrawerStack().length, 8);
  assert.deepEqual(edit.getDrawerStack(), [{ key: 'edit', id: '123' }]);
  assert.equal(history.location.search, '?page=5&pageSize=10');
  const legacy = '#district.detail=gn%3A1';
  assert.deepEqual(url.getDrawerStack(legacy), []);
  assert.deepEqual(district.getDrawerStack(legacy), [{ key: 'detail', id: 'gn:1' }]);
});

test('animation compares keys and opaque ids by value', () => {
  const current = { ids: [{ key: 'detail', id: '123' }], phase: 'idle' };
  assert.equal(reconcile(current, [{ ...current.ids[0] }]), current);
  assert.equal(reconcile(current, [{ key: 'edit', id: '123' }]).phase, 'closing');
});

function account(...codes) {
  return {
    user: { user_id: 'alice' },
    userStatus: 'ready',
    menuStatus: 'ready',
    menuPaths: { [pathname]: { actions: codes.map((code) => ({ code })) } },
  };
}

test('legacy and routed permission lookup, placeholder and root account', () => {
  const global = account('query', 'add', 'extra');
  global.menuPaths['/legacy'] = { actions: [{ code: 'edit' }] };
  assert.ok(permissions.checkActionPermission(global.menuPaths, 'edit'));
  assert.ok(
    permissions.checkActionPermission(global.menuPaths, 'extra', pathname + '?page=3#detail=x')
  );
  const access = () => permissions.getPageAccess(global, {}, pathname);
  assert.ok(access().add && !access().edit && !access().del);
  global.user = { user_name: 'admin' };
  assert.equal(access().ready, false);
  global.user.user_id = '';
  assert.equal(access().userId, 'admin');
  assert.equal(access().ready, true);
});

function mount(global, effects = {}) {
  const actions = [];
  const element = () =>
    route({ global, effects, dispatch: (a) => actions.push(a), sysdistrict: model.state });
  const entry = element();
  const page = new entry.type(entry.props);
  page.setState = (patch) => {
    page.state = { ...page.state, ...patch };
  };
  page.componentDidMount();
  return {
    page,
    actions,
    element,
    key: entry.key,
    update() {
      page.props = element().props;
      page.componentDidUpdate();
    },
    fetches: () => actions.filter((a) => a.type === 'sysdistrict/fetch'),
    details: () => page.render().props.children?.[1]?.type === Details,
  };
}

for (const query of [false, true]) {
  for (const view of [false, true]) {
    test(`District request and detail mount gates query=${query} view=${view}`, () => {
      history.replace(pathname + '?x=1&page=2&pageSize=10#tab&district.detail=a&detail=b');
      const app = mount(account(query && 'query', view && 'view'));
      assert.equal(app.fetches().length, Number(query));
      if (!query) assert.deepEqual(app.actions, []);
      assert.equal(app.details(), false);
      app.fetches()[0]?.onTotal(25);
      assert.equal(app.details(), query && view);
      assert.equal(history.location.search, '?x=1&page=2&pageSize=10');
      assert.equal(
        history.location.hash,
        query && view ? '#tab&district.detail=a&detail=b' : '#tab'
      );
    });
  }
}

test('loading and failed access keep the deep link and allow retry without list requests', () => {
  history.replace(pathname + '#detail=a');
  const global = account('query', 'view');
  assert.deepEqual(mount(global, { 'global/fetchMenuTree': true }).actions, []);
  global.menuStatus = 'failed';
  const app = mount(global);
  assert.deepEqual(app.actions, []);
  assert.equal(app.page.props.access.failed, true);
  app.page.retryAccess();
  assert.deepEqual(
    app.actions.map((a) => a.type),
    ['global/fetchUser', 'global/fetchMenuTree']
  );
  assert.equal(history.location.hash, '#detail=a');
});

test('validate page 99 before seeding two levels, close both, then navigate history', () => {
  history.push('/previous');
  history.push(pathname + '?page=99&pageSize=10#detail=a&detail=b', { origin: 'menu' });
  const index = history.index;
  const app = mount(account('query', 'view'));
  app.fetches()[0].onTotal(25);
  assert.equal(app.details(), false);
  app.update();
  assert.deepEqual(
    app.fetches().map((a) => a.params.current),
    [99, 3]
  );
  app.fetches()[1].onTotal(25);
  assert.equal(app.details(), true);
  district.seedDrawerHistory();
  district.seedDrawerHistory();
  assert.equal(history.index, index + 2);
  for (const hash of ['#detail=a', '']) {
    district.closeDrawer();
    assert.equal(history.location.hash, hash);
    assert.equal(history.location.search, '?page=3&pageSize=10');
    assert.equal(history.location.state.origin, 'menu');
    app.update();
  }
  assert.equal(app.fetches().length, 2);
  assert.equal(history.index, index);
  history.back();
  assert.equal(history.location.pathname, '/previous');
  for (const hash of ['', '#detail=a', '#detail=a&detail=b']) {
    history.forward();
    assert.equal(history.location.search, '?page=3&pageSize=10');
    assert.equal(history.location.hash, hash);
  }
});

function request(action) {
  const iterator = model.effects.fetch[0](action, { put: (a) => a.type, call: () => 'query' });
  assert.equal(iterator.next().value, 'listPending');
  assert.equal(iterator.next().value, 'query');
  return iterator;
}

test('account replacement or loss of query invalidates in-flight data, loss of view removes detail', () => {
  for (const change of ['account', 'query']) {
    const global = account('query', 'view');
    const app = mount(global);
    const pending = request(app.fetches()[0]);
    if (change === 'account') global.user = { user_id: 'bob' };
    else global.menuPaths = {};
    assert.notEqual(app.key, app.element().key);
    app.page.componentWillUnmount();
    assert.equal(app.actions.at(-1).type, 'sysdistrict/resetAccess');
    assert.ok(pending.next({ code: 0, burden: { list: [], pagination: { total: 0 } } }).done);
  }
  history.replace(pathname + '#detail=a');
  const global = account('query', 'view');
  const app = mount(global);
  app.fetches()[0].onTotal(1);
  assert.ok(app.details());
  global.menuPaths = account('query').menuPaths;
  app.update();
  assert.equal(app.details(), false);
  assert.equal(history.location.hash, '');
  assert.equal(app.fetches().length, 1);
});

test('malformed responses, network and business errors fail, legitimate empty results succeed', () => {
  const run = () => request({ isCurrent: () => true });
  for (const burden of [
    undefined,
    {},
    { list: [] },
    { pagination: null },
    { pagination: { total: 1 } },
    { list: {}, pagination: { total: 0 } },
    { list: [], pagination: { total: 0, current: -1 } },
    ...[-1, 1.5, '10', NaN, Infinity].map((total) => ({ list: [], pagination: { total } })),
  ])
    assert.equal(run().next({ code: 0, burden }).value, 'listFailed');
  assert.equal(run().throw(new Error('offline')).value, 'listFailed');
  const burden = { list: null, pagination: { total: 0 } };
  assert.equal(run().next({ code: 403, burden }).value, 'listFailed');
  assert.equal(run().next({ code: 0, burden }).value, 'saveData');
});

test('global effects distinguish failed initialization from a successful empty menu on retry', () => {
  const store = { remove() {}, getExpirableItem() {}, setExpirableItem() {} };
  const global = load('models/global.md.js', {
    '@/utils/store': { __esModule: true, default: store, storeKeys: { MenuCache: 'menu' } },
  }).default;
  let state = global.state;
  const access = () => permissions.getPageAccess(state, {}, pathname);
  const run = (name, response) => {
    const it = global.effects[name][0](
      { pathname },
      {
        put(action) {
          const reducer = global.reducers[action.type];
          if (reducer) state = reducer(state, action);
        },
        call: () => 'request',
      }
    );
    it.next();
    assert.equal(access().ready, false);
    assert.equal(it.next().value, 'request');
    if (response instanceof Error) it.throw(response);
    else {
      let step = it.next(response);
      while (!step.done) step = it.next();
    }
  };
  assert.equal(access().ready, false);
  run('fetchUser', { code: 0, burden: { user_name: 'admin' } });
  assert.ok(access().failed);
  run('fetchUser', { code: 0, burden: { user_name: 'admin', user_id: '' } });
  run('fetchMenuTree', new Error('offline'));
  assert.ok(access().failed);
  run('fetchMenuTree', { code: 403 });
  assert.ok(access().failed);
  run('fetchMenuTree', { code: 0, burden: { list: [] } });
  assert.ok(access().ready && !access().failed && !access().query);
});
