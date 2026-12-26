import type { QuoteRequest } from './models';

interface OrderIntent {
  fingerprint: string;
  requestId: string;
}

function key(scope: string) {
  return 'anan/order-intent/v1/' + scope;
}

export function orderRequestId(scope: string, request: QuoteRequest) {
  const items = [...request.items].sort((first, second) => first.skuId - second.skuId);
  const fingerprint = JSON.stringify({ items, addressId: request.addressId, couponId: request.couponId });
  const existing = wx.getStorageSync<OrderIntent | undefined>(key(scope));
  if (existing?.fingerprint === fingerprint) return existing.requestId;

  const requestId = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) +
    '-' + Math.random().toString(36).slice(2);
  wx.setStorageSync(key(scope), { fingerprint, requestId });
  return requestId;
}

export function clearOrderRequest(scope: string) {
  wx.removeStorageSync(key(scope));
}


interface PendingPayment {
  number: string;
  fromCart: boolean;
}

function paymentKey(scope: string) {
  return 'anan/checkout-payment/v1/' + scope;
}

export function pendingPayment(scope: string) {
  return wx.getStorageSync<PendingPayment | undefined>(paymentKey(scope));
}

export function rememberPayment(scope: string, payment: PendingPayment) {
  wx.setStorageSync(paymentKey(scope), payment);
}

export function clearPendingPayment(scope: string) {
  wx.removeStorageSync(paymentKey(scope));
}
