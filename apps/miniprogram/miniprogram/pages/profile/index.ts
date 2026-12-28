import { syncCartBadge } from '../../lib/cart';
import { api, clearSession, errorMessage, session, updateCustomer } from '../../lib/api';
import type { Customer } from '../../lib/models';
import { openLogin, toggleRefresh } from '../../lib/navigation';

Page({
  data: {
    customer: null as Customer | null,
    maskedPhone: '',
    error: '',
  },
  onReady() { syncCartBadge(); },
  onShow() {
    syncCartBadge();
    void this.refresh();
  },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  useCustomer(customer: Customer | null) {
    this.setData({
      customer,
      maskedPhone: customer?.phone?.replace(/^(\d{3})\d{4}(\d{4})$/, '$1 **** $2') || '',
    });
  },
  async refresh() {
    const existing = session();
    this.useCustomer(existing?.user || null);
    this.setData({ error: '' });
    if (!existing) return;
    try {
      const customer = await api<Customer>('/me', { signedIn: true });
      if (session()?.token !== existing.token) return;
      updateCustomer(customer);
      this.useCustomer(customer);
    } catch (error) {
      this.useCustomer(session()?.user || null);
      this.setData({ error: errorMessage(error) });
    }
  },
  login() { openLogin(); },
  bindPhone() { openLogin(true); },
  openPage(event: WechatMiniprogram.TouchEvent) {
    if (!session()) {
      openLogin();
      return;
    }
    const page = event.currentTarget.dataset.page as string;
    void wx.navigateTo({ url: '/pages/' + page + '/index' });
  },
  async logout() {
    const confirm = await wx.showModal({
      title: '退出登录',
      content: '再次登录即可查看你的地址、优惠券与订单。',
      confirmText: '退出',
      confirmColor: '#993C4A',
    });
    if (!confirm.confirm) return;
    clearSession();
    this.useCustomer(null);
    this.setData({ error: '' });
    const offer = this.selectComponent('#personal-offer');
    if (offer) void offer.load();
  },
});
