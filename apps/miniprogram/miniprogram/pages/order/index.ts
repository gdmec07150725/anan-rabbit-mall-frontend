import { api, errorMessage, session } from '../../lib/api';
import { addressText, dateText, orderStatusText, yuan } from '../../lib/display';
import type { Order } from '../../lib/models';
import { openLogin, toggleRefresh } from '../../lib/navigation';

function orderDetail(order: Order) {
  return {
    ...order,
    date: dateText(order.createdAt),
    statusLabel: orderStatusText(order),
    fullAddress: addressText(order.address),
    items: order.items.map((line) => ({ ...line, lineTotal: yuan(line.priceCents * line.quantity) })),
    packages: order.packages.map((parcel) => ({ ...parcel, date: dateText(parcel.shippedAt) })),
    subtotal: yuan(order.subtotalCents),
    discount: yuan(order.discountCents),
    shipping: yuan(order.shippingCents),
    total: yuan(order.totalCents),
  };
}

Page({
  data: {
    id: 0,
    placed: false,
    signedIn: false,
    loading: true,
    error: '',
    order: null as ReturnType<typeof orderDetail> | null,
  },
  onLoad(query) { this.setData({ id: Number(query.id) || 0, placed: query.placed === '1' }); },
  onShow() { void this.refresh(); },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  login() { openLogin(); },
  async refresh() {
    this.setData({ signedIn: !!session(), loading: !!session(), error: '' });
    if (!session()) {
      this.setData({ order: null });
      return;
    }
    try {
      const order = await api<Order>('/orders/' + this.data.id, { signedIn: true });
      this.setData({ order: orderDetail(order), loading: false });
    } catch (error) {
      this.setData({ signedIn: !!session(), loading: false, error: errorMessage(error) });
    }
  },
  copyTracking(event: WechatMiniprogram.TouchEvent) {
    const id = Number(event.currentTarget.dataset.id);
    const trackingNumber = this.data.order?.packages.find((parcel) => parcel.id === id)?.trackingNumber;
    if (trackingNumber) {
      void wx.setClipboardData({ data: trackingNumber, fail: () => { void wx.showToast({ title: '复制失败，请重试', icon: 'none' }); } });
    }
  },
  viewOrders() { void wx.redirectTo({ url: '/pages/orders/index' }); },
});
