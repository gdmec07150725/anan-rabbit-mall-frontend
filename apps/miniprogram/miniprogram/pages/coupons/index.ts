import { api, errorMessage, session, showError } from '../../lib/api';
import { couponCard } from '../../lib/display';
import type { Coupon, CustomerCoupons } from '../../lib/models';
import { openLogin, toggleRefresh } from '../../lib/navigation';

const statuses: Record<string, string> = { available: '可使用', used: '已使用', expired: '已过期' };

Page({
  data: {
    signedIn: false,
    loading: true,
    error: '',
    pending: 0,
    available: [] as ReturnType<typeof couponCard>[],
    claimed: [] as Array<ReturnType<typeof couponCard<Coupon & { status: string }>> & { statusLabel: string }>,
  },
  onShow() { void this.refresh(); },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  login() { openLogin(); },
  async refresh() {
    this.setData({ loading: !!session(), signedIn: !!session(), error: '' });
    if (!session()) {
      this.setData({ available: [], claimed: [] });
      return;
    }
    try {
      const data = await api<CustomerCoupons>('/coupons', { signedIn: true });
      this.setData({
        available: data.available.map(couponCard),
        claimed: data.claimed.map((coupon) => ({ ...couponCard(coupon), statusLabel: statuses[coupon.status] || '暂不可用' })),
        loading: false,
      });
    } catch (error) {
      this.setData({ loading: false, signedIn: !!session(), error: errorMessage(error) });
    }
  },
  async claim(event: WechatMiniprogram.TouchEvent) {
    if (this.data.pending) return;
    const id = Number(event.currentTarget.dataset.id);
    this.setData({ pending: id });
    try {
      await api('/coupons/' + id + '/claim', { method: 'POST', signedIn: true });
      await this.refresh();
      void wx.showToast({ title: '已领取', icon: 'success' });
    } catch (error) {
      this.setData({ signedIn: !!session() });
      showError(error);
    } finally {
      this.setData({ pending: 0 });
    }
  },
});
