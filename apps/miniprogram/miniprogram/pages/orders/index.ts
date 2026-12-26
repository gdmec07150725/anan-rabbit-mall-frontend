import { api, errorMessage, session } from '../../lib/api';
import { dateText, orderStatusText, yuan } from '../../lib/display';
import type { Order } from '../../lib/models';
import { browseCategory, openLogin, toggleRefresh } from '../../lib/navigation';

function orderCard(order: Order) {
  const itemCount = order.items.reduce((total, line) => total + line.quantity, 0);
  const firstItem = order.items[0];
  return {
    ...order,
    itemCount,
    summary: firstItem ? firstItem.productName + ' / ' + firstItem.skuName : '',
    extra: order.items.length > 1 ? '等 ' + order.items.length + ' 个规格' : '',
    date: dateText(order.createdAt),
    total: yuan(order.totalCents),
    statusLabel: orderStatusText(order),
  };
}

Page({
  data: {
    signedIn: false,
    loading: true,
    error: '',
    orders: [] as ReturnType<typeof orderCard>[],
  },
  onShow() { void this.refresh(); },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  login() { openLogin(); },
  browse() { browseCategory(); },
  async refresh() {
    this.setData({ signedIn: !!session(), loading: !!session(), error: '' });
    if (!session()) {
      this.setData({ orders: [] });
      return;
    }
    try {
      const orders = await api<Order[]>('/orders', { signedIn: true });
      this.setData({ orders: orders.map(orderCard), loading: false });
    } catch (error) {
      this.setData({ signedIn: !!session(), loading: false, error: errorMessage(error) });
    }
  },
});
