import { apiOrigin } from './config';
import type { OrderLine, Product, Sku } from './models';

export const maximumQuantity = 999;

export interface CartLine extends OrderLine {
  productId: number;
  productName: string;
  skuName: string;
}

function cartKey() { return 'anan/cart/v1/' + apiOrigin(); }

export function readCart(): CartLine[] {
  const data = wx.getStorageSync<CartLine[] | undefined>(cartKey());
  return Array.isArray(data) ? data : [];
}

export function writeCart(lines: CartLine[]) {
  wx.setStorageSync(cartKey(), lines);
}

// Refresh from a visible tab, including after returning from product or checkout.
export function syncCartBadge(lines = readCart()) {
  const quantity = lines.reduce((total, line) => total + line.quantity, 0);
  const fail = (error: WechatMiniprogram.GeneralCallbackResult) => console.warn('购物车角标更新失败', error.errMsg);
  if (quantity > 0) {
    void wx.setTabBarBadge({ index: 2, text: quantity > 99 ? '99+' : String(quantity), fail });
  } else {
    void wx.removeTabBarBadge({ index: 2, fail });
  }
}

export function cartLine(product: Product, sku: Sku, quantity: number): CartLine {
  return { skuId: sku.id, quantity, productId: product.id, productName: product.name, skuName: sku.name };
}

export function addToCart(product: Product, sku: Sku, quantity: number) {
  const lines = readCart();
  const current = lines.find((line) => line.skuId === sku.id);
  if ((current?.quantity || 0) + quantity > maximumQuantity) {
    throw new Error('每个规格最多可选购 ' + maximumQuantity + ' 件。');
  }
  writeCart(current
    ? lines.map((line) => line.skuId === sku.id ? { ...line, quantity: line.quantity + quantity } : line)
    : [...lines, cartLine(product, sku, quantity)]);
}

export function removeOrderedItems(ordered: OrderLine[]) {
  const quantities = new Map(ordered.map((line) => [line.skuId, line.quantity]));
  const remaining = readCart().map((line) => ({
    ...line,
    quantity: line.quantity - (quantities.get(line.skuId) || 0),
  })).filter((line) => line.quantity > 0);
  writeCart(remaining);
}

export interface CheckoutDraft {
  source: 'cart' | 'buy';
  lines: OrderLine[];
}

let draft: CheckoutDraft | null = null;

export function startCheckout(source: CheckoutDraft['source'], selected: OrderLine[]) {
  draft = { source, lines: selected.map(({ skuId, quantity }) => ({ skuId, quantity })) };
  void wx.navigateTo({ url: '/pages/checkout/index' });
}

export function checkoutDraft() { return draft; }

export function discardCheckout() { draft = null; }
