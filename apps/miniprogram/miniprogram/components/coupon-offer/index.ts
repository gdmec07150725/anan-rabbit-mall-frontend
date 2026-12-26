import { api, session, showError, userScope } from '../../lib/api';
import { couponCard } from '../../lib/display';
import type { CustomerCoupons } from '../../lib/models';

Component({
  options: { styleIsolation: 'apply-shared' },
  data: {
    offers: [] as ReturnType<typeof couponCard>[],
    pending: 0,
    generation: 0,
  },
  lifetimes: {
    attached() { void this.load(); },
  },
  pageLifetimes: {
    show() { void this.load(); },
  },
  methods: {
    async load() {
      const generation = this.data.generation + 1;
      this.setData({ generation });
      const scope = userScope();
      if (!scope) {
        this.setData({ offers: [], pending: 0 });
        return;
      }
      try {
        const result = await api<CustomerCoupons>('/coupons', { signedIn: true });
        if (generation !== this.data.generation || scope !== userScope()) return;
        const dismissed = wx.getStorageSync<number[]>('anan/dismissed-coupons/v1/' + scope) || [];
        this.setData({ offers: result.available.filter((offer) => !dismissed.includes(offer.id)).map(couponCard) });
      } catch {
        if (!session()) this.setData({ offers: [] });
      }
    },
    dismiss() {
      if (this.data.pending) return;
      const scope = userScope();
      if (scope) {
        const key = 'anan/dismissed-coupons/v1/' + scope;
        const earlier = wx.getStorageSync<number[]>(key) || [];
        const ids = [...new Set([...earlier, ...this.data.offers.map((offer) => offer.id)])];
        wx.setStorageSync(key, ids);
      }
      this.setData({ offers: [] });
    },
    async claim(event: WechatMiniprogram.TouchEvent) {
      if (this.data.pending) return;
      const id = Number(event.currentTarget.dataset.id);
      this.setData({ pending: id });
      try {
        await api('/coupons/' + id + '/claim', { method: 'POST', signedIn: true });
        this.setData({ offers: this.data.offers.filter((offer) => offer.id !== id) });
        void wx.showToast({ title: '已领取', icon: 'success' });
      } catch (error) {
        showError(error);
      } finally {
        this.setData({ pending: 0 });
      }
    },
    stopScroll() {},
  },
});
