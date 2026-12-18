import { message } from 'antd';
import qs from 'qs';

import * as districtService from '@/services/sysdistrict.svc';
import store from '@/utils/store';

export function validListResponse(response) {
  const { list, pagination } = response?.burden || {};
  return (
    response?.code === 0 &&
    Number.isSafeInteger(pagination?.total) &&
    pagination.total >= 0 &&
    !Array.isArray(pagination) &&
    ['current', 'pageSize'].every(
      (key) =>
        !(key in pagination) || (Number.isSafeInteger(pagination[key]) && pagination[key] > 0)
    ) &&
    (Array.isArray(list) || (list == null && pagination.total === 0))
  );
}

const initialState = {
  data: { list: [], total: 0 },
  listFailed: false,
  refreshVersion: 0,
  submitting: false,
  formType: '',
  formTitle: '',
  formID: '',
  formDrawerOpen: false,
  formVisible: false,
  formData: {},
};

export default {
  namespace: 'sysdistrict',
  state: initialState,
  effects: {
    fetch: [
      function* fetch({ params, onTotal, isCurrent }, { call, put }) {
        yield put({ type: 'listPending' });
        let response;
        try {
          response = yield call(districtService.query, params);
        } catch {
          // The request layer handles transport notifications. Show retry inline only.
          response = null;
        }
        if (!isCurrent()) return;
        if (!validListResponse(response)) {
          yield put({ type: 'listFailed' });
          return;
        }
        const {
          list,
          pagination: { total },
        } = response.burden;
        yield put({ type: 'saveData', payload: { list: list || [], total } });
        onTotal(total);
      },
      { type: 'takeLatest' },
    ],
    *loadForm({ payload, isCurrent }, { put }) {
      yield put({ type: 'saveFormType', payload: payload.type });

      yield put({
        type: 'changeFormDrawerOpen',
        payload: true,
      });

      yield [
        put({
          type: 'saveFormTitle',
          payload: '新建行政区域',
        }),
        put({
          type: 'saveFormID',
          payload: '',
        }),
        put({
          type: 'saveFormData',
          payload: {},
        }),
      ];

      console.log(' ----- ======  222222  ', payload);

      if (payload.type === 'E') {
        yield [
          put({
            type: 'saveFormTitle',
            payload: '编辑行政区域',
          }),
          put({
            type: 'saveFormID',
            payload: payload.id,
          }),
          put({
            type: 'fetchForm',
            isCurrent,
            payload: { id: payload.id },
          }),
        ];
      } else {
        console.log(' ----- ======  33333  ');

        yield [
          put({
            type: 'changeFormVisible',
            payload: true,
          }),
        ];
      }
    },
    *fetchForm({ payload, isCurrent }, { call, put, select }) {
      const response = yield call(districtService.get, payload.id);
      if (
        !isCurrent() ||
        !(yield select(
          ({ sysdistrict }) => sysdistrict.formDrawerOpen && sysdistrict.formID === payload.id
        ))
      )
        return;
      const { code, burden } = response;
      if (code === 0) {
        yield [
          put({
            type: 'saveFormData',
            payload: burden,
          }),
          put({
            type: 'changeFormVisible',
            payload: true,
          }),
        ];
      }
    },
    *submit({ payload, isCurrent }, { call, put, select }) {
      yield put({
        type: 'changeSubmitting',
        payload: true,
      });
      console.log(' ---- ==== ==payload= ', payload);

      const params = { ...payload };
      const formType = yield select((state) => state.sysdistrict.formType);
      let success = false;
      if (formType === 'E') {
        const id = yield select((state) => state.sysdistrict.formID);
        const response = yield call(districtService.update, id, params);
        const { code } = response;
        if (code === 0) {
          success = true;
        }
      } else {
        const response = yield call(districtService.create, params);
        const { code, burden } = response;
        if (code === 0) {
          success = true;
        }
      }

      if (!isCurrent()) return;
      yield put({
        type: 'changeSubmitting',
        payload: false,
      });

      if (success) {
        message.success('保存成功');
        yield put({
          type: 'changeFormDrawerOpen',
          payload: false,
        });

        yield put({ type: 'refreshList' });
      }
    },
    *del({ payload, isCurrent }, { call, put }) {
      const response = yield call(districtService.del, payload.id);
      if (!isCurrent()) return;
      const { code } = response;
      if (code === 0) {
        message.success('删除成功');
        yield put({ type: 'refreshList' });
      }
    },
    *changeStatus({ payload, isCurrent }, { call, put, select }) {
      let response;
      if (payload.is_active === true) {
        response = yield call(districtService.enable, payload.id);
      } else {
        response = yield call(districtService.disable, payload.id);
      }

      if (!isCurrent()) return;
      const { code } = response;
      if (code === 0) {
        let msg = '启用成功';
        if (payload.is_active === false) {
          msg = '停用成功';
        }
        message.success(msg);
        const data = yield select((state) => state.sysdistrict.data);
        const newData = { list: [], total: data.total };

        for (let i = 0; i < data.list.length; i += 1) {
          const item = data.list[i];
          if (item.id === payload.id) {
            item.is_active = payload.is_active;
          }
          newData.list.push(item);
        }

        yield put({
          type: 'saveData',
          payload: newData,
        });
      }
    },

    *fetchAllDistricts({ params, callback = null, userId, isCurrent }, { call, put, select }) {
      const nparams = params;
      let mkey = nparams.pid;
      if (nparams && (nparams.pid === '' || nparams.pid === null || nparams.pid === undefined)) {
        nparams.pid = '-';
      }

      if (nparams && !nparams.current) {
        nparams.current = 1;
      }

      if (nparams && !nparams.pageSize) {
        nparams.pageSize = 100;
      }

      const skey = qs.stringify({ userId, ...nparams });
      // console.log(' ----- === ----- == skey == ', skey);

      let list = store.getExpirableItem(skey);
      if (!list || list.length === 0) {
        let response = yield call(districtService.getSubs, nparams.pid, nparams);
        if (!isCurrent()) return;
        const { code, burden } = response;
        if (code === 0) {
          list = burden.list || [];
          if (list.length > 0) {
            store.setExpirableItem(skey, list, 20);
          }
        }
      }

      // yield put({
      //   type: 'saveSubDistrict',
      //   pid: nparams.pid,
      //   payload: list,
      // });
      if (callback) {
        callback(list);
      }
    },
  },
  reducers: {
    resetAccess() {
      return initialState;
    },
    listPending(state) {
      return { ...state, listFailed: false, data: { ...state.data, list: [] } };
    },
    listFailed(state) {
      return { ...state, listFailed: true };
    },
    saveData(state, { payload }) {
      return { ...state, data: payload };
    },
    refreshList(state) {
      return { ...state, refreshVersion: state.refreshVersion + 1 };
    },
    changeFormVisible(state, { payload }) {
      if (payload) {
        return { ...state, formDrawerOpen: payload, formVisible: payload };
      }
      return { ...state, formVisible: payload };
    },
    changeFormDrawerOpen(state, { payload }) {
      if (!payload) {
        return {
          ...state,
          formDrawerOpen: payload,
          formVisible: payload,
          formData: {},
          formID: '',
        };
      }
      return { ...state, formDrawerOpen: payload };
    },
    saveFormTitle(state, { payload }) {
      return { ...state, formTitle: payload };
    },
    saveFormType(state, { payload }) {
      return { ...state, formType: payload };
    },
    saveFormID(state, { payload }) {
      return { ...state, formID: payload };
    },
    saveFormData(state, { payload }) {
      return { ...state, formData: payload };
    },
    changeSubmitting(state, { payload }) {
      return { ...state, submitting: payload };
    },
  },
};
