import PButton from '@/components/PermButton';
import type { SysDistrctItem } from '@/scheme/sysdistrict.sch';
import * as districtService from '@/services/sysdistrict.svc';
import { checkActionPermission } from '@/utils/checkPermission';
import context from '@/utils/context';
import { finish, reconcile, type Animation } from '@/utils/drawerStack';
import { PlusOutlined } from '@ant-design/icons';
import { useLocation } from '@umijs/max';
import { Alert, Badge, Button, Descriptions, Drawer, Skeleton, Space } from 'antd';
import React, { useContext, useEffect, useState } from 'react';
import styles from './DistrictDetail.less';
import {
  closeDrawer,
  getDrawerStack,
  maxDepth,
  openDrawer,
  seedDrawerHistory,
} from './districtUrl';

type Actions = {
  onAddClick: () => void;
  onEdit: (item: SysDistrctItem) => void;
};

export default function DistrictDetails({ formOpen, ...props }: Actions & { formOpen: boolean }) {
  const { hash } = useLocation();
  const { menuPaths } = useContext(context.GlobalContext) as { menuPaths?: object };
  const allowed = checkActionPermission(menuPaths, 'view');
  const [animation, setAnimation] = useState<Animation>({ ids: [], phase: 'idle' });
  useEffect(seedDrawerHistory, []);
  useEffect(() => {
    setAnimation((current) =>
      reconcile(
        current,
        getDrawerStack(hash).map((entry) => entry.id)
      )
    );
  }, [hash, animation]);

  const { ids, phase } = animation;
  return ids.reduceRight<React.ReactNode>((child, id, index) => {
    // Portals are siblings in the DOM. Offset each ancestor by all visible descendants.
    const top = index === ids.length - 1;
    return (
      <DistrictDetail
        key={id}
        {...props}
        id={id}
        ids={ids}
        distance={48 * Math.max(1, ids.length - index - (phase === 'closing' ? 2 : 1))}
        index={index}
        allowed={allowed}
        active={top && phase !== 'closing' && !formOpen}
        open={!top || phase !== 'closing'}
        afterOpenChange={(opened) => {
          if (top) setAnimation((current) => finish(current, opened));
        }}
      >
        {child}
      </DistrictDetail>
    );
  }, null);
}

type District = SysDistrctItem & { merge_sname?: string; sort?: number };
const pending = new Map<string, Promise<District>>();

async function loadDistrict(id: string): Promise<District> {
  if (id === '.' || id === '..') throw new Error('行政区域编号无效');
  const result = await districtService.view(encodeURIComponent(id));
  const status = result?.response?.status ?? result?.code;
  if (status === 403) throw new Error('无权查看此行政区域');
  if (status === 404 || (status === 0 && !result.burden?.id)) throw new Error('未找到此行政区域');
  if (status !== 0 || result.burden.id !== id) throw new Error('无法加载行政区域，请稍后重试');
  return result.burden;
}

function DistrictDetail({
  id,
  ids,
  index,
  distance,
  allowed,
  active,
  open,
  afterOpenChange,
  onAddClick,
  onEdit,
  children,
}: Actions & {
  id: string;
  ids: string[];
  index: number;
  distance: number;
  allowed: boolean;
  active: boolean;
  open: boolean;
  afterOpenChange: (visible: boolean) => void;
  children: React.ReactNode;
}) {
  const [record, setData] = useState<District>();
  const [failure, setFailure] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!allowed) return undefined;
    let live = true;
    setFailure('');
    const request = pending.get(id) ?? loadDistrict(id).finally(() => pending.delete(id));
    pending.set(id, request);
    request.then(
      (data) => {
        if (live) setData(data);
      },
      (error) => {
        if (live) setFailure(error.message || '加载失败');
      }
    );
    return () => {
      live = false;
    };
  }, [id, allowed, attempt]);
  const detailData = allowed ? record : undefined;
  const error = allowed ? failure : '无权查看此行政区域';
  const parentId = detailData?.parent?.id || detailData?.pid;
  const onClose = () => {
    if (active) closeDrawer();
  };

  return (
    <Drawer
      rootClassName={styles.detail}
      placement="right"
      size="min(850px, 94vw)"
      push={{ distance }}
      motion={{
        motionName: 'ant-drawer-panel-motion-right',
        motionDeadline: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 300,
      }}
      styles={{ mask: index ? { background: 'rgba(0,0,0,0.08)', backdropFilter: 'none' } : {} }}
      mask={{ closable: active }}
      keyboard={active}
      focusable={{ trap: active }}
      title={detailData ? `行政区域--${detailData.name}` : '行政区域'}
      onClose={onClose}
      open={open}
      afterOpenChange={afterOpenChange}
      footer={
        <Space className={styles.drawerFooter}>
          <Space style={{ textAlign: 'left' }}>
            <Button onClick={onClose} style={{ marginRight: 8 }}>
              关 闭
            </Button>
          </Space>
          <Space style={{ textAlign: 'right' }}>
            <PButton
              code="add"
              key="add"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => onAddClick()}
            >
              新建
            </PButton>
            <PButton
              code="edit"
              type="primary"
              onClick={() => onEdit(detailData)}
              danger
              disabled={!detailData}
            >
              编 辑
            </PButton>
            <Button type="default" onClick={onClose}>
              取 消
            </Button>
          </Space>
        </Space>
      }
    >
      {error && (
        <Alert
          type="error"
          showIcon
          title={error}
          action={allowed && <Button onClick={() => setAttempt((n) => n + 1)}>重试</Button>}
        />
      )}
      {!detailData && !error && <Skeleton active />}
      {detailData && (
        <div>
          <Descriptions column={2} title="基本信息">
            <Descriptions.Item label="名称" key="name">
              {detailData.name}
            </Descriptions.Item>
            <Descriptions.Item label="上级" key="parent">
              {parentId &&
              detailData.parent?.name &&
              ids.length < maxDepth &&
              !ids.includes(parentId) ? (
                <Button
                  type="link"
                  style={{ padding: 0, height: 'auto' }}
                  disabled={!active}
                  onClick={() => openDrawer('detail', parentId)}
                >
                  {detailData.parent.name}
                </Button>
              ) : (
                detailData.parent?.name
              )}
            </Descriptions.Item>

            <Descriptions.Item label="短名称" key="sname">
              {detailData.sname}
            </Descriptions.Item>
            <Descriptions.Item label="简称" key="abbr">
              {detailData.abbr}
            </Descriptions.Item>

            <Descriptions.Item label="行政名称" key="merge_name">
              {detailData.merge_name}
            </Descriptions.Item>
            <Descriptions.Item label="行政短名称" key="merge_sname">
              {detailData.merge_sname}
            </Descriptions.Item>
            <Descriptions.Item label="行政后缀" key="suffix">
              {detailData.suffix}
            </Descriptions.Item>
            <Descriptions.Item label="统计编号" key="st_code">
              {detailData.st_code}
            </Descriptions.Item>
          </Descriptions>
          &nbsp;
          <Descriptions column={2} title="详细信息">
            <Descriptions.Item label="排序" key="sort">
              {detailData.sort}
            </Descriptions.Item>

            <Descriptions.Item label="状态">
              {detailData.is_active ? (
                <Badge status="success" text="启用" />
              ) : (
                <Badge status="error" text="停用" />
              )}
            </Descriptions.Item>

            <Descriptions.Item label="是否主要">
              {detailData.is_main ? (
                <Badge status="success" text="主要" />
              ) : (
                <Badge status="error" text="非主要" />
              )}
            </Descriptions.Item>

            <Descriptions.Item label="是否真实区域">
              {detailData.is_real ? (
                <Badge status="success" text="真实" />
              ) : (
                <Badge status="error" text="非真实" />
              )}
            </Descriptions.Item>

            <Descriptions.Item label="是否热点区域">
              {detailData.is_hot ? (
                <Badge status="success" text="热点" />
              ) : (
                <Badge status="error" text="非热点" />
              )}
            </Descriptions.Item>

            <Descriptions.Item label="是否直辖">
              {detailData.is_direct ? (
                <Badge status="success" text="直辖" />
              ) : (
                <Badge status="error" text="非直辖" />
              )}
            </Descriptions.Item>
          </Descriptions>
          &nbsp;
          <Descriptions column={2} title="树形信息">
            <Descriptions.Item label="树id" key="tree_id">
              {detailData.tree_id}
            </Descriptions.Item>
            <Descriptions.Item label="树左值" key="tree_left">
              {detailData.tree_left}
            </Descriptions.Item>
            <Descriptions.Item label="树右值" key="tree_right">
              {detailData.tree_right}
            </Descriptions.Item>
            <Descriptions.Item label="是否子叶" key="isLeaf">
              {detailData.is_leaf ? (
                <Badge status="success" text="子叶" />
              ) : (
                <Badge status="error" text="非子叶" />
              )}
            </Descriptions.Item>
          </Descriptions>
          &nbsp;
          <Descriptions column={1} title="地理信息">
            <Descriptions.Item label="经纬度" key="longlat">
              {`${detailData.longitude ?? '—'}, ${detailData.latitude ?? '—'}`}
            </Descriptions.Item>
          </Descriptions>
          &nbsp;
        </div>
      )}
      {children}
    </Drawer>
  );
}
