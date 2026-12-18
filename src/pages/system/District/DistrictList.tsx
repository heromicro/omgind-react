import type { ColumnsState, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { connect, history, useLocation } from '@umijs/max';
import { Alert, Button, Card, Modal, Select, Space, Spin, Tag } from 'antd';
import isEqual from 'lodash/isEqual';
import React, { PureComponent } from 'react';

import PButton from '@/components/PermButton';
import PageHeaderLayout from '@/layouts/PageHeaderLayout';
import { showPButtons } from '@/utils/uiutil';

import { SysDistrctItem } from '@/scheme/sysdistrict.sch';

import { getPageAccess } from '@/utils/checkPermission';
import { makeupSortKey } from '@/utils/urlutil';

import DistrictDetails from './DistrictDetail';
import DistrictDrawerForm from './DistrictDrawerForm';

import {
  correctPagination,
  pageSizes,
  readPagination,
  resetPagination,
  setPagination,
} from '@/utils/urlList';
import styles from './DistrictList.less';
import { clearDrawers, openDrawer } from './districtUrl';

type Props = {
  access: ReturnType<typeof getPageAccess>;
  location: ReturnType<typeof useLocation>;
  dispatch: (action: object) => void;
  loading: boolean;
  sysdistrict: {
    data: { list: SysDistrctItem[]; total: number };
    listFailed: boolean;
    refreshVersion: number;
    formDrawerOpen: boolean;
    formType: string;
  };
};

const initialState = {
  selectedRowKeys: [] as React.Key[],
  selectedRows: [] as SysDistrctItem[],
  columnsStateMap: {
    name_en: { order: 2 },
    initials: { order: 3 },
    sname: { show: true, order: 4 },
    sname_en: { order: 5 },
    abbr: { order: 6 },
    pinyin: { order: 7 },
    merge_name: { show: false, order: 8 },
    merge_sname: { show: false, order: 9 },
    suffix: { order: 10 },
    tree_id: { show: true, order: 11 },
    tree_level: { order: 12 },
    tree_left: { order: 13 },
    tree_right: { order: 14 },
    is_leaf: { order: 15 },
    zip_code: { order: 16 },
    area_code: { order: 17 },
    is_active: { order: 18 },
    is_real: { order: 19 },
    is_hot: { order: 20 },
    is_direct: { order: 21 },
    sort: { order: 22 },
    extra: { order: 23 },
  } as Record<string, ColumnsState>,
  countries: [] as SysDistrctItem[],
  provinces: [] as SysDistrctItem[],
  cities: [] as SysDistrctItem[],
  country: undefined as string,
  province: undefined as string,
  city: undefined as string,
  search: {},
  filters: {},
  sort: {} as Record<string, 'ascend' | 'descend'>,
  revision: 0,
  paginationValidated: false,
};

class DistrictList extends PureComponent<Props, typeof initialState> {
  private lastQuery?: object;

  state = initialState;

  componentDidMount() {
    this.mounted = true;
    this.syncList();
    if (!this.props.access.query) return;
    this.dispatch({
      type: 'sysdistrict/fetchAllDistricts',
      params: { pid: '', is_real: true },
      callback: (res) => {
        this.setState({
          countries: res || [],
        });
      },
    });
  }

  onItemDisableClick = (item) => {
    this.dispatch({
      type: 'sysdistrict/changeStatus',
      payload: { id: item.id, is_active: false },
    });
  };

  onItemEnableClick = (item) => {
    this.dispatch({
      type: 'sysdistrict/changeStatus',
      payload: { id: item.id, is_active: true },
    });
  };

  onItemEditClick = (item) => {
    if (!this.mounted || !this.props.access.edit) return;
    this.dispatch({
      type: 'sysdistrict/loadForm',
      payload: {
        type: 'E',
        id: item.id,
      },
    });
  };

  onAddClick = () => {
    if (!this.mounted || !this.props.access.add) return;
    this.dispatch({
      type: 'sysdistrict/loadForm',
      payload: {
        type: 'A',
      },
    });
  };

  onItemDelClick = (item) => {
    if (!this.mounted || !this.props.access.del) return;
    Modal.confirm({
      title: `确定删除【行政区域：${item.name}】？`,
      okText: '确认',
      okType: 'danger',
      cancelText: '取消',
      onOk: this.onDelOKClick.bind(this, item.id),
    });
  };

  onDelOKClick(id) {
    if (!this.mounted || !this.props.access.del) return;
    this.dispatch({
      type: 'sysdistrict/del',
      payload: { id },
    });
    this.clearSelectRows();
  }

  clearSelectRows = () => {
    const { selectedRowKeys } = this.state;
    if (selectedRowKeys.length === 0) {
      return;
    }
    this.setState({ selectedRowKeys: [], selectedRows: [] });
  };

  onMainTableSelectChange = (
    newSelectedRowKeys: React.Key[],
    newSelectedRows: SysDistrctItem[],
    info
  ) => {
    // console.log(' ======== ======== === newSelectedRowKeys ', newSelectedRowKeys);
    // console.log(' ======== ======== === newSelectedRows ', newSelectedRows);
    // console.log(' ======== ======== === info ', info);
    // console.log(' ======== ======== === info.type ', info.type);

    this.setState({ selectedRowKeys: newSelectedRowKeys, selectedRows: newSelectedRows });
  };

  onMainTableSelectRow = (record, selected) => {
    const keys = [];
    const rows = [];
    if (selected) {
      keys.push(record.id);
      rows.push(record);
    }
    this.setState({
      selectedRowKeys: keys,
      selectedRows: rows,
    });
  };

  componentDidUpdate() {
    const { access, sysdistrict } = this.props;
    if (sysdistrict.formDrawerOpen && !(sysdistrict.formType === 'E' ? access.edit : access.add)) {
      this.onDataFormClose();
    }
    this.syncList();
  }

  private mounted = false;

  componentWillUnmount() {
    this.mounted = false;
    this.lastQuery = undefined;
    this.props.dispatch({ type: 'sysdistrict/resetAccess' });
  }

  // A form update may render before Umi publishes the matching URL.
  syncList = () => {
    const { access, location, sysdistrict } = this.props;
    if (!access.ready || location.pathname !== history.location.pathname) return;
    if (!access.query || !access.view) clearDrawers();
    if (!access.query) return;
    if (location.search !== history.location.search) return;
    const { current, pageSize, needsCorrection } = readPagination(location.search);
    if (needsCorrection) {
      correctPagination();
      return;
    }
    const { search, filters, sort, revision } = this.state;
    const params = { ...search, ...filters, ...makeupSortKey(sort), current, pageSize };
    const query = { params, revision, refreshVersion: sysdistrict.refreshVersion };
    if (isEqual(this.lastQuery, query)) return;
    this.lastQuery = query;
    this.clearSelectRows();
    this.dispatch({
      type: 'sysdistrict/fetch',
      params,
      onTotal: (total: number) => {
        if (
          !this.mounted ||
          this.lastQuery !== query ||
          location.search !== history.location.search
        )
          return;
        // Seed only after the final page is known, never on the invalid parent URL.
        correctPagination(total);
        if (history.location.search === location.search && !this.state.paginationValidated) {
          this.setState({ paginationValidated: true });
        }
      },
    });
  };

  refresh = () => this.setState(({ revision }) => ({ revision: revision + 1 }));

  onMainTableChange = (pagination, filters, sorter, { action }) => {
    const { current, pageSize } = readPagination(history.location.search);
    if (action === 'paginate') {
      setPagination(pagination);
      return;
    }
    const sort = {};
    (Array.isArray(sorter) ? sorter : [sorter]).forEach(({ field, order }) => {
      if (field && order) sort[field] = order;
    });
    const active = Object.fromEntries(Object.entries(filters).filter(([, value]) => value != null));
    if (current !== 1) setPagination({ current: 1, pageSize });
    this.setState({ sort, filters: active });
  };

  onResetFormClick = () => {
    resetPagination();
    this.setState(({ revision }) => ({
      country: undefined,
      province: undefined,
      city: undefined,
      provinces: [],
      cities: [],
      search: {},
      filters: {},
      sort: {},
      revision: revision + 1,
    }));
  };

  onSearchFormSubmit = (values) => {
    const { country, province, city } = this.state;
    const { current, pageSize } = readPagination(history.location.search);
    const search = Object.fromEntries(
      Object.entries({ ...values, pid: city || province || country }).filter(
        ([, value]) => value != null && value !== ''
      )
    );
    if (current !== 1) setPagination({ current: 1, pageSize });
    this.setState(({ revision }) => ({ search, revision: revision + 1 }));
  };

  onDataFormSubmit = (data) => {
    const { access, sysdistrict } = this.props;
    if (!(sysdistrict.formType === 'E' ? access.edit : access.add)) return;
    this.dispatch({
      type: 'sysdistrict/submit',
      payload: data,
    });

    this.clearSelectRows();
  };

  onDataFormClose = () => {
    console.log(' ------ = === - - cancel');

    this.dispatch({
      type: 'sysdistrict/changeFormDrawerOpen',
      payload: false,
    });
  };

  dispatch = (action) => {
    const { dispatch, access } = this.props;
    if (!this.mounted || !access.query) return;
    dispatch({
      ...action,
      userId: access.userId,
      isCurrent: () => this.mounted && this.props.access.query,
    });
  };

  onCountrySelectChange = (country: string) => {
    this.setState({ country, province: undefined, city: undefined, provinces: [], cities: [] });
    this.dispatch({
      type: 'sysdistrict/fetchAllDistricts',
      params: { pid: country, is_real: true },
      callback: (res) => {
        if (this.state.country === country) this.setState({ provinces: res || [] });
      },
    });
  };

  onProvinceSelectChange = (province: string) => {
    this.setState({ province, city: undefined, cities: [] });
    this.dispatch({
      type: 'sysdistrict/fetchAllDistricts',
      params: { pid: province, is_real: true },
      callback: (res) => {
        if (this.state.province === province) this.setState({ cities: res || [] });
      },
    });
  };

  renderDrawerForm() {
    return <DistrictDrawerForm width={850} onSubmit={this.onDataFormSubmit} />;
  }

  retryAccess = () => {
    const { dispatch, location } = this.props;
    dispatch({ type: 'global/fetchUser' });
    dispatch({ type: 'global/fetchMenuTree', pathname: location.pathname });
  };

  render() {
    const { access } = this.props;
    if (access.failed)
      return (
        <Alert
          type="error"
          title="权限加载失败"
          action={<Button onClick={this.retryAccess}>重试</Button>}
        />
      );
    if (!access.ready) return <Spin />;
    if (!access.query) return <Alert type="warning" title="无权查询行政区域" />;
    const {
      loading,
      sysdistrict: {
        data: { list, total },
        listFailed,
        formDrawerOpen,
      },
    } = this.props;

    // console.log(' -- --- == == = --- list: ', list);
    // console.log(' -- --- == == = --- location: ', location);

    const { selectedRows, selectedRowKeys, columnsStateMap, countries, provinces, cities } =
      this.state;
    // console.log(' -- --- == == = --- countries: ', countries);
    // console.log(' -- --- == == = --- provinces: ', provinces);
    // console.log(' -- --- == == = --- cities: ', cities);

    const columns: ProColumns<SysDistrctItem>[] = [
      {
        title: '父级',
        dataIndex: 'pid',
        hideInTable: true,
        formItemRender: () => (
          <Space wrap>
            <Select
              style={{ width: 90 }}
              value={this.state.country}
              onChange={this.onCountrySelectChange}
              options={countries.map((oitem) => ({ label: oitem.name, value: oitem.id }))}
            />
            <Select
              style={{ width: 90 }}
              value={this.state.province}
              onChange={this.onProvinceSelectChange}
              options={provinces.map((oitem) => ({ label: oitem.name, value: oitem.id }))}
            />
            <Select
              value={this.state.city}
              onChange={(city) => this.setState({ city })}
              style={{ width: 90 }}
              options={cities.map((oitem) => ({ label: oitem.name, value: oitem.id }))}
            />
          </Space>
        ),
      },
      {
        title: '名称',
        dataIndex: 'name',
        fixed: 'left',
      },
      {
        title: '名称[英语]',
        dataIndex: 'name_en',
      },
      {
        title: '简码',
        dataIndex: 'initials',
      },
      {
        title: '短名称',
        dataIndex: 'sname',
      },
      {
        title: '短名称[英语]',
        dataIndex: 'sname_en',
      },
      {
        title: '简称',
        dataIndex: 'abbr',
      },
      {
        title: '拼音',
        dataIndex: 'pinyin',
      },
      {
        title: '行政名称',
        dataIndex: 'merge_name',
      },
      {
        title: '行政短称',
        dataIndex: 'merge_sname',
      },
      {
        title: '行政后缀',
        dataIndex: 'suffix',
        search: false,
      },
      {
        title: '邮编',
        dataIndex: 'zip_code',
        search: false,
      },
      {
        title: '区号',
        dataIndex: 'area_code',
        search: false,
      },
      {
        title: '树ID',
        dataIndex: 'tree_id',
        valueType: 'digit',
        sorter: { multiple: 1 },
        sortOrder: this.state.sort.tree_id || null,
      },
      {
        title: '树层级',
        dataIndex: 'tree_level',
        valueType: 'digit',
        sorter: { multiple: 2 },
        sortOrder: this.state.sort.tree_level || null,
      },
      {
        title: '树左值',
        dataIndex: 'tree_left',
        valueType: 'digit',
      },
      {
        title: '树右值',
        dataIndex: 'tree_right',
        valueType: 'digit',
      },
      {
        title: '是否真实区',
        dataIndex: 'is_real',
        valueType: 'select',
        valueEnum: {
          true: { text: '是', status: 'Default' },
          false: { text: '否', status: 'Default' },
        },
        render: (val) => {
          if (val) {
            return <Tag color="#87d068">真</Tag>;
          }
          return <Tag color="#f50">虚</Tag>;
        },
      },
      {
        title: '是否热门',
        dataIndex: 'is_hot',
        valueType: 'select',
        valueEnum: {
          true: { text: '是', status: 'Default' },
          false: { text: '否', status: 'Default' },
        },
        render: (val) => {
          if (val) {
            return <Tag color="#87d068">是</Tag>;
          }
          return <Tag color="#f50">否</Tag>;
        },
      },
      {
        title: '是否直辖',
        dataIndex: 'is_direct',
        valueType: 'select',
        valueEnum: {
          true: { text: '是', status: 'Default' },
          false: { text: '否', status: 'Default' },
        },
        render: (val) => {
          if (val) {
            return <Tag color="#87d068">是</Tag>;
          }
          return <Tag color="#f50">否</Tag>;
        },
      },
      {
        title: '是否叶子',
        dataIndex: 'is_leaf',
        valueType: 'select',
        valueEnum: {
          true: { text: '是', status: 'Default' },
          false: { text: '否', status: 'Default' },
        },
        render: (val) => {
          if (val) {
            return <Tag color="#87d068">是</Tag>;
          }
          return <Tag color="#f50">否</Tag>;
        },
      },
      {
        title: '状态',
        dataIndex: 'is_active',
        valueType: 'select',
        valueEnum: {
          true: { text: '有效', status: 'Default' },
          false: { text: '失效', status: 'Error' },
        },
        render: (val) => {
          if (val) {
            return <Tag color="#87d068">启用</Tag>;
          }
          return <Tag color="#f50">停用</Tag>;
        },
      },
      {
        title: '排序',
        dataIndex: 'sort',
        search: false,
      },
      {
        title: '备注',
        dataIndex: 'extra',
        search: false,
        width: '180px',
        ellipsis: true,
      },
      {
        title: '操作',
        dataIndex: 'option',
        search: false,
        fixed: 'right',
        width: '60px',
        render: (val, record, row) => {
          if (!access.view) return null;
          return (
            <PButton
              type="link"
              code="view"
              onClick={() => {
                openDrawer('detail', record.id);
              }}
            >
              查看
            </PButton>
          );
        },
      },
    ];

    const { current, pageSize } = readPagination(this.props.location.search);
    const paginationProps = {
      showSizeChanger: true,
      showQuickJumper: true,
      showTotal: (count) => <span>共{count}条</span>,
      current,
      pageSize,
      total: this.state.paginationValidated ? total : 0,
      pageSizeOptions: pageSizes,
    };

    const breadcrumbList = [{ title: '系统管理' }, { title: '行政区域', href: '/system/district' }];

    return (
      <PageHeaderLayout title="行政区域" breadcrumbList={breadcrumbList}>
        <Card size="small" bordered={false}>
          <div className={styles.tableList}>
            <div>
              <ProTable<SysDistrctItem>
                scroll={{ x: 'max-content' }}
                rowSelection={{
                  fixed: 'left',
                  selectedRowKeys,
                  onSelect: this.onMainTableSelectRow,
                  onChange: this.onMainTableSelectChange,
                }}
                headerTitle={loading ? <Spin size="small" /> : undefined}
                options={{ reload: this.refresh }}
                onSubmit={this.onSearchFormSubmit}
                onReset={this.onResetFormClick}
                rowKey={(record) => record.id}
                dataSource={this.state.paginationValidated ? list : []}
                locale={
                  listFailed
                    ? {
                        emptyText: (
                          <Space>
                            行政区域加载失败<Button onClick={this.refresh}>重试</Button>
                          </Space>
                        ),
                      }
                    : undefined
                }
                columns={columns}
                columnsState={{
                  persistenceType: 'localStorage',
                  // persistenceKey: `columns-state-${location.pathname}`,
                  value: columnsStateMap,
                  onChange: (map: Record<string, ColumnsState>) => {
                    console.log(' ------ ====== map ', map);
                    this.setState({
                      columnsStateMap: map,
                    });
                  },
                }}
                pagination={paginationProps}
                onChange={this.onMainTableChange}
                size="small"
                toolBarRender={() =>
                  showPButtons(
                    selectedRows,
                    this.onAddClick,
                    this.onItemEditClick,
                    this.onItemDelClick,
                    this.onItemEnableClick,
                    this.onItemDisableClick
                  )
                }
              />
            </div>
          </div>
        </Card>
        {access.view && this.state.paginationValidated && (
          <DistrictDetails
            onAddClick={this.onAddClick}
            onEdit={this.onItemEditClick}
            formOpen={formDrawerOpen}
          />
        )}
        {this.state.paginationValidated &&
          (this.props.sysdistrict.formType === 'E' ? access.edit : access.add) &&
          this.renderDrawerForm()}
      </PageHeaderLayout>
    );
  }
}

type RoutedProps = Omit<Props, 'location' | 'access'> & {
  global: Parameters<typeof getPageAccess>[0];
  effects: Record<string, boolean>;
};

function RoutedPage({ global, effects, ...props }: RoutedProps) {
  const location = useLocation();
  const access = getPageAccess(global, effects, location.pathname);
  // Unmounting also invalidates callbacks, local selections and in-flight detail data.
  const scope = JSON.stringify([access.userId, access.ready, access.query]);
  return <DistrictList key={scope} {...props} location={location} access={access} />;
}

export default connect(
  ({
    global,
    loading,
    sysdistrict,
  }: {
    global: RoutedProps['global'];
    loading: { effects: RoutedProps['effects'] };
    sysdistrict: Props['sysdistrict'];
  }) => ({
    global,
    effects: loading.effects,
    loading: loading.effects['sysdistrict/fetch'],
    sysdistrict,
  })
)(RoutedPage);
