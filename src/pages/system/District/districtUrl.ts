import { createDrawerNavigation } from '@/utils/urlDrawer';
import { createPagination } from '@/utils/urlPagination';
import { history } from '@umijs/max';

export const pageSizes = [10, 20, 50, 100];
export const maxDepth = 8;

export const { readPagination, setPagination, resetPagination, correctPagination } =
  createPagination(() => history, { current: 1, pageSize: 10, pageSizeOptions: pageSizes });

export const { getDrawerStack, openDrawer, closeDrawer, seedDrawerHistory } =
  createDrawerNavigation(() => history, {
    keys: ['detail'],
    aliases: { 'district.detail': 'detail' },
    maxDepth,
  });
