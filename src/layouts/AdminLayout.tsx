import { MenuIconRegistry } from '@/components/MenuIcon';
import React from 'react';
import { connect, Link, Outlet, useLocation, history } from '@umijs/max';
import { ProLayout } from '@ant-design/pro-components';
import { Dropdown, Grid } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import UpdatePasswordDialog from '@/components/UpdatePasswordDialog';
import context from '@/utils/context';
import { clearOrgan } from '@/utils/request';
import logo from '../assets/logo.svg';

interface MenuNode {
  id: string;
  name: string;
  is_show?: boolean | null;
  router?: string;
  icon?: string;
  children?: MenuNode[];
}
interface MenuRoute {
  menuDepth: number;
  icon?: React.ReactNode;
  key: string;
  name: string;
  path?: string;
  children?: MenuRoute[];
}
interface AdminLayoutProps {
  global: {
    title: string;
    menus: MenuNode[];
    user: { real_name: string; user_name: string };
  };
  dispatch: (action: { type: string; pathname?: string }) => void;
  location: ReturnType<typeof useLocation>;
  narrowScreen: boolean;
}

function findOpenMenuKeys(routes: MenuRoute[], pathname: string): string[] | undefined {
  for (const route of routes) {
    const childKeys = route.children && findOpenMenuKeys(route.children, pathname);
    if (childKeys) return [route.key, ...childKeys];
    if (route.path === pathname) return [];
  }
  return undefined;
}

class AdminLayout extends React.PureComponent<AdminLayoutProps> {
  state: {
    passwordVisible: boolean;
    collapsed?: boolean;
    menuOpenState?: { pathname: string; keys: string[] };
  } = {
    passwordVisible: false,
  };

  componentDidMount() {
    this.props.dispatch({ type: 'global/fetchUser' });
    this.props.dispatch({
      type: 'global/fetchMenuTree',
      pathname: this.props.location.pathname,
    });
  }

  buildMenuRoutes(items: MenuNode[] = [], depth = 0): MenuRoute[] {
    const routes: MenuRoute[] = [];
    for (const item of items) {
      if (!item.name || item.is_show === false) continue;
      routes.push({
        key: item.id,
        menuDepth: depth,
        name: item.name,
        icon: MenuIconRegistry.render(item.icon),
        path: item.router || undefined,
        children: item.children?.length ? this.buildMenuRoutes(item.children, depth + 1) : undefined,
      });
    }
    return routes;
  }

  handleAccountMenu = ({ key }: { key: string }) => {
    if (key === 'organization') { clearOrgan(); history.replace('/authen/signin'); return; }
    if (key === 'password') {
      this.setState({ passwordVisible: true });
      return;
    }
    this.props.dispatch({ type: 'signin/signOut' });
  };

  closePasswordDialog = () => {
    this.setState({ passwordVisible: false });
  };

  renderMenuItem = (item: { path?: string; icon?: React.ReactNode; menuDepth?: number }, content: React.ReactNode) => {
    if (item.menuDepth && item.icon) {
      content = <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{item.icon}{content}</span>;
    }
    if (item.path?.startsWith('http')) {
      return <a href={item.path} target="_blank" rel="noopener noreferrer">{content}</a>;
    }
    return <Link to={item.path || '/'}>{content}</Link>;
  };

  renderAccount = (_: unknown, content: React.ReactNode) => (
    <Dropdown menu={{
      items: [
        { key: 'organization', label: '切换组织' },
        { key: 'password', label: '修改密码' },
        { key: 'signout', label: '退出登录' },
      ],
      onClick: this.handleAccountMenu,
    }}>{content}</Dropdown>
  );

  render() {
    const { global, location } = this.props;
    const { collapsed, menuOpenState } = this.state;
    const routes = this.buildMenuRoutes(global.menus);
    const openKeys = menuOpenState?.pathname === location.pathname
      ? menuOpenState.keys
      : findOpenMenuKeys(routes, location.pathname) || [];

    return (
      <ProLayout
        title={global.title}
        logo={logo}
        layout="mix"
        siderMenuType="sub"
        splitMenus={false}
        collapsed={collapsed ?? this.props.narrowScreen}
        onCollapse={(nextCollapsed) => this.setState({ collapsed: nextCollapsed })}
        location={location}
        route={{ path: '/', children: routes }}
        openKeys={openKeys}
        onOpenChange={(keys) => {
          this.setState({ menuOpenState: { pathname: location.pathname, keys } });
        }}
        menuItemRender={this.renderMenuItem}
        avatarProps={{
          icon: <UserOutlined />,
          title: global.user.real_name || global.user.user_name,
          render: this.renderAccount,
        }}
      >
        <context.GlobalContext.Provider value={global}>
          <Outlet />
        </context.GlobalContext.Provider>
        <UpdatePasswordDialog
          visible={this.state.passwordVisible}
          onCancel={this.closePasswordDialog}
        />
      </ProLayout>
    );
  }
}

// Router hooks stay at the boundary; layout behavior lives in the class.
function RoutedAdminLayout(props: Omit<AdminLayoutProps, 'location' | 'narrowScreen'>) {
  const location = useLocation();
  const { md } = Grid.useBreakpoint();
  return <AdminLayout {...props} location={location} narrowScreen={md === false} />;
}
export default connect(({ global }) => ({ global }))(RoutedAdminLayout);
