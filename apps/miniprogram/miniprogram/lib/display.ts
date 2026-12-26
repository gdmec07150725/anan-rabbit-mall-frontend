import { productImage } from './api';
import type { AddressFields, Coupon, Order, Product } from './models';

export function yuan(cents: number) {
  return (cents / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function dateText(value: string) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const two = (part: number) => String(part).padStart(2, '0');
  return date.getFullYear() + '.' + two(date.getMonth() + 1) + '.' + two(date.getDate());
}

export function addressText(address: Pick<AddressFields, 'province' | 'city' | 'district' | 'detail'>) {
  const region = [...new Set([address.province, address.city, address.district])];
  return [...region, address.detail].filter(Boolean).join(' ');
}

export function statusText(status: Order['status']) {
  const statuses: Record<Order['status'], string> = {
    pending: '待商家确认',
    confirmed: '备货中',
    shipped: '已发货',
    cancelled: '已取消',
  };
  return statuses[status] || status;
}

export function productCard(product: Product) {
  const prices = product.skus.map((sku) => sku.priceCents);
  const minimum = prices.length ? Math.min(...prices) : 0;
  return {
    ...product,
    image: productImage(product.imageUrl),
    price: prices.length ? yuan(minimum) : '',
    from: prices.some((price) => price !== minimum),
    unavailable: product.frozen || prices.length === 0,
  };
}

export function couponCard<T extends Coupon>(coupon: T) {
  return {
    ...coupon,
    value: yuan(coupon.valueCents),
    threshold: coupon.minSpendCents ? '满 ¥' + yuan(coupon.minSpendCents) + ' 可用' : '无门槛',
    validity: dateText(coupon.startsAt) + ' – ' + dateText(coupon.endsAt),
  };
}

export function orderStatusText(order: Pick<Order, 'status' | 'refundStatus'>) {
  if (order.refundStatus === 'success') return '已退款';
  if (order.refundStatus === 'requesting' || order.refundStatus === 'processing') return '退款处理中';
  if (order.refundStatus === 'abnormal' || order.refundStatus === 'closed') return '退款待处理';
  return statusText(order.status);
}
