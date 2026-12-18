import { history } from '@umijs/max';
import { createDrawerNavigation } from './urlDrawer';
import { createPagination } from './urlPagination';

export const pageSizes = [10, 20, 50, 100];
export const drawerDefaults = { keys: ['detail'], maxDepth: 8 } as const;

export const { readPagination, setPagination, resetPagination, correctPagination } =
  createPagination(() => history, { current: 1, pageSize: 10, pageSizeOptions: pageSizes });

export const { getDrawerStack, openDrawer, closeDrawer, clearDrawers, seedDrawerHistory } =
  createDrawerNavigation(() => history, drawerDefaults);
