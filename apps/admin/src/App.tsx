import {
  App as AntApp, Button, Dropdown, Drawer, Form, Input,
} from 'antd';
import {
  AppstoreOutlined, BarsOutlined, DownOutlined, GiftOutlined, LineChartOutlined, LockOutlined,
  LogoutOutlined, MenuOutlined, SettingOutlined, ShopOutlined, TeamOutlined, UserOutlined,
} from '@ant-design/icons';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ApiError, createApi, errorText } from './api';
import type { AdminSession, SignInCredentials } from './api';
import { Brand, ErrorBanner } from './ui';

const Overview = lazy(() => import('./Overview'));
const Catalog = lazy(() => import('./Catalog'));
const Orders = lazy(() => import('./Orders'));
const Customers = lazy(() => import('./Customers'));
const Coupons = lazy(() => import('./Coupons'));
const Settings = lazy(() => import('./Settings'));

const navigation = [
  { key: 'overview', title: '经营概览', icon: LineChartOutlined },
  { key: 'products', title: '商品管理', icon: AppstoreOutlined },
  { key: 'orders', title: '订单管理', icon: BarsOutlined },
  { key: 'customers', title: '客户管理', icon: TeamOutlined },
  { key: 'coupons', title: '优惠券', icon: GiftOutlined },
  { key: 'settings', title: '店铺设置', icon: SettingOutlined },
] as const;

const authApi = createApi();

function readRoute() {
  const [page, search] = window.location.hash.slice(1).split('?');
  return {
    page: navigation.find(item => item.key === page) ?? navigation[0],
    params: new URLSearchParams(search),
  };
}

export default function App() {
  const { message } = AntApp.useApp();
  const [session, setSession] = useState<AdminSession | null>();
  const [route, setRoute] = useState(readRoute);
  const contentRef = useRef<HTMLElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionError, setSessionError] = useState<string>();

  useEffect(() => {
    const onHashChange = () => {
      setRoute(readRoute());
      setMenuOpen(false);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    sessionStorage.removeItem('anan-rabbit-mall-admin-token');
    authApi.get<AdminSession>('/admin/auth/session', controller.signal).then(setSession).catch(reason => {
      if (controller.signal.aborted) return;
      setSession(null);
      if (!(reason instanceof ApiError && reason.status === 401)) setSessionError(errorText(reason));
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    document.title = session ? route.page.title + ' | 安安家的兔毛' : '商家后台 | 安安家的兔毛';
  }, [route.page.title, session]);

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [route.page.key]);

  const resetSession = useCallback(() => {
    setSession(null);
    setMenuOpen(false);
  }, []);

  const api = useMemo(() => createApi(resetSession), [resetSession]);

  async function signOut() {
    try {
      await authApi.write('/admin/auth/logout', 'POST');
      setSessionError(undefined);
      resetSession();
    } catch (reason) {
      message.error(errorText(reason));
    }
  }

  const navList = <nav className="sidebar-nav" aria-label="商家后台导航">
    {navigation.map(({ key, title, icon: Icon }) => <a key={key} href={'#' + key}
      aria-current={route.page.key === key ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
      <Icon aria-hidden="true" /><span>{title}</span>
    </a>)}
  </nav>;

  if (session === undefined) return <div className="page-loading" role="status">正在加载…</div>;
  if (session === null) return <SignIn initialError={sessionError} onSignIn={value => {
    setSessionError(undefined);
    setSession(value);
    message.success('已登录商家后台');
  }} />;

  return <div className="admin-shell">
    <aside className="sidebar">
      <div className="sidebar-top"><Brand /></div>
      {navList}
      <div className="sidebar-footer"><ShopOutlined /><span>安安家的兔毛</span><i aria-hidden="true" /></div>
    </aside>
    <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} placement="left" title={<Brand />}
      size={248} className="mobile-navigation" styles={{ body: { padding: 0 } }}>{navList}</Drawer>
    <div className="workspace">
      <header className="workspace-header">
        <Button className="mobile-toggle" aria-label="打开导航" type="text" icon={<MenuOutlined />}
          onClick={() => setMenuOpen(true)} />
        <div className="breadcrumb"><span>商家后台</span><i aria-hidden="true">/</i><strong>{route.page.title}</strong></div>
        <Dropdown menu={{ items: [{ key: 'logout', icon: <LogoutOutlined />, label: '退出登录' }], onClick: signOut }} trigger={['click']} placement="bottomRight">
          <Button type="text" className="user-menu" aria-label="账号菜单">
            <span className="user-avatar" aria-hidden="true">安</span><span className="user-name">店铺管理员</span><DownOutlined />
          </Button>
        </Dropdown>
      </header>
      <main className={'workspace-main' + (route.page.key === 'overview' ? ' overview-workspace' : '')} id="main-content" aria-label={route.page.title} ref={contentRef} tabIndex={0}>
        <Suspense fallback={<div className="page-loading" role="status">正在加载…</div>}>
          {route.page.key === 'overview' && <Overview api={api} />}
          {route.page.key === 'products' && <Catalog api={api} />}
          {route.page.key === 'orders' && <Orders api={api} params={route.params} />}
          {route.page.key === 'customers' && <Customers api={api} />}
          {route.page.key === 'coupons' && <Coupons api={api} />}
          {route.page.key === 'settings' && <Settings api={api} />}
        </Suspense>
      </main>
    </div>
  </div>;
}

function SignIn({ initialError, onSignIn }: { initialError?: string; onSignIn: (session: AdminSession) => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(initialError);

  async function signIn(credentials: SignInCredentials) {
    setSaving(true);
    setError(undefined);
    try {
      const session = await authApi.write<AdminSession>('/admin/auth/login', 'POST', credentials);
      onSignIn(session);
    } catch (reason) {
      setError(errorText(reason));
    } finally {
      setSaving(false);
    }
  }

  return <main className="sign-in">
    <div className="sign-in-brand">
      <Brand />
      <div className="sign-in-motif" aria-hidden="true"><i /><b /><span /></div>
    </div>
    <section className="sign-in-content" aria-labelledby="sign-in-title">
      <div className="sign-in-form">
        <div className="sign-in-heading">
          <h1 id="sign-in-title">登录商家后台</h1>
        </div>
        <ErrorBanner error={error} />
        <Form layout="vertical" onFinish={signIn} requiredMark={false}>
          <Form.Item label="账号" name="username" rules={[{ required: true, whitespace: true, message: '请输入账号' }]}>
            <Input prefix={<UserOutlined />} size="large" autoComplete="username" maxLength={256} />
          </Form.Item>
          <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} size="large" autoComplete="current-password" maxLength={256} />
          </Form.Item>
          <Button type="primary" htmlType="submit" size="large" loading={saving} block>登录</Button>
        </Form>
      </div>
    </section>
  </main>;
}
