import { createDrawerNavigation } from '@/utils/urlDrawer';
import { drawerDefaults } from '@/utils/urlList';
import { history } from '@umijs/max';

export const { getDrawerStack, openDrawer, closeDrawer, clearDrawers, seedDrawerHistory } =
  createDrawerNavigation(() => history, {
    ...drawerDefaults,
    aliases: { 'district.detail': 'detail' },
  });
