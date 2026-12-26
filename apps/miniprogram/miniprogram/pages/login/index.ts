import { api, errorMessage, saveSession, session, updateCustomer } from '../../lib/api';
import { localDemoEnabled } from '../../lib/config';
import type { Customer, Session } from '../../lib/models';
import { backToPrevious } from '../../lib/navigation';

type LoginResult = Session & { nicknamePending?: boolean };

Page({
  data: {
    step: 'login' as 'login' | 'nickname' | 'phone',
    bindRequired: false,
    demo: false,
    error: '',
    pending: false,
  },
  onLoad(query) {
    this.setData({
      bindRequired: query.bind === '1',
      step: session() ? 'phone' : 'login',
      demo: localDemoEnabled(),
    });
  },
  async login(event: WechatMiniprogram.TouchEvent) {
    if (this.data.pending) return;
    const demo = event.currentTarget.dataset.demo === true && localDemoEnabled();
    this.setData({ pending: true, error: '' });
    try {
      const result: LoginResult = demo
        ? await api<Session>('/auth/demo', { method: 'POST', data: { name: '演示顾客' } })
        : await this.wechatLogin();
      saveSession({ token: result.token, user: result.user });
      if (result.nicknamePending) {
        this.setData({ step: 'nickname' });
      } else {
        this.continueAfterLogin(result.user);
      }
    } catch (error) {
      this.setData({ error: errorMessage(error) });
    } finally {
      this.setData({ pending: false });
    }
  },
  async wechatLogin() {
    let code: string;
    try {
      code = (await wx.login()).code;
    } catch {
      throw new Error('微信登录暂时不可用，请重试。');
    }
    if (!code) throw new Error('微信未返回登录凭证，请重试。');
    return api<LoginResult>('/auth/wechat', { method: 'POST', data: { code } });
  },
  continueAfterLogin(user: Customer) {
    if (this.data.bindRequired && !user.phone) {
      this.setData({ step: 'phone', error: '' });
    } else {
      backToPrevious();
    }
  },
  skipNickname() {
    const user = session()?.user;
    if (!this.data.pending && user) this.continueAfterLogin(user);
  },
  async saveNickname(event: WechatMiniprogram.FormSubmit<{ nickname: string }>) {
    if (this.data.pending) return;
    const name = (event.detail.value.nickname || '').trim();
    if (!name) {
      this.setData({ error: '请先在键盘上方点选「使用微信昵称」。' });
      return;
    }
    const token = session()?.token;
    this.setData({ pending: true, error: '' });
    try {
      const user = await api<Customer>('/me/nickname', { method: 'POST', data: { name }, signedIn: true });
      if (session()?.token !== token) return;
      updateCustomer(user);
      this.continueAfterLogin(user);
    } catch (error) {
      this.setData({ error: errorMessage(error), step: session() ? 'nickname' : 'login' });
    } finally {
      this.setData({ pending: false });
    }
  },
  bindWechatPhone(event: WechatMiniprogram.CustomEvent<{ code?: string; errMsg?: string }>) {
    if (!event.detail.code) {
      this.setData({ error: '请授权手机号后继续。' });
      return;
    }
    void this.bind(event.detail.code);
  },
  bindDemo() {
    if (localDemoEnabled()) void this.bind('demo:13800138000');
  },
  async bind(code: string) {
    if (this.data.pending) return;
    this.setData({ pending: true, error: '' });
    try {
      const user = await api<Customer>('/me/phone', { method: 'POST', data: { code }, signedIn: true });
      updateCustomer(user);
      void wx.showToast({ title: '手机号已绑定', icon: 'success' });
      backToPrevious();
    } catch (error) {
      this.setData({ error: errorMessage(error), step: session() ? 'phone' : 'login' });
    } finally {
      this.setData({ pending: false });
    }
  },
});
