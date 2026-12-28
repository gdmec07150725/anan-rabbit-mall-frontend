import { previewImageFile } from '../../lib/preview-images';
import { api, errorMessage, productImage } from '../../lib/api';
import { maximumQuantity, readCart, startCheckout, syncCartBadge, writeCart } from '../../lib/cart';
import type { CartLine } from '../../lib/cart';
import { yuan } from '../../lib/display';
import type { Product } from '../../lib/models';
import { browseCategory, toggleRefresh } from '../../lib/navigation';

interface CartView extends CartLine {
  available: boolean;
  selected: boolean;
  image: string;
  price: string;
}

Page({
  data: {
    lines: [] as CartView[],
    products: [] as Product[],
    loading: false,
    error: '',
    excluded: [] as number[],
    count: 0,
    subtotal: '0',
    allSelected: false,
    availableCount: 0,
    maximumQuantity,
    version: 0,
  },
  onReady() { syncCartBadge(); },
  onShow() {
    syncCartBadge();
    void this.refresh();
  },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  async refresh() {
    const version = this.data.version + 1;
    this.setData({ version, loading: true, error: '' });
    this.renderCart();
    try {
      const products = readCart().length ? await api<Product[]>('/products') : [];
      if (version !== this.data.version) return;
      this.setData({ products, loading: false });
      this.renderCart();
    } catch (error) {
      if (version === this.data.version) this.setData({ loading: false, error: errorMessage(error) });
    }
  },
  renderCart() {
    const byProduct = new Map(this.data.products.map((product) => [product.id, product]));
    const excluded = new Set(this.data.excluded);
    let subtotal = 0;
    let count = 0;
    let availableCount = 0;
    let selectedCount = 0;
    const lines = readCart().map((line) => {
      const product = byProduct.get(line.productId);
      const sku = product?.skus.find((entry) => entry.id === line.skuId);
      const available = !!sku && !product?.frozen;
      const selected = available && !excluded.has(line.skuId);
      if (available) availableCount++;
      if (selected && sku) {
        subtotal += line.quantity * sku.priceCents;
        count += line.quantity;
        selectedCount++;
      }
      return {
        ...line,
        productName: product?.name || line.productName,
        skuName: sku?.name || line.skuName,
        available,
        selected,
        image: productImage(product?.imageUrl),
        price: sku ? yuan(sku.priceCents) : '',
      };
    });
    this.setData({ lines, count, subtotal: yuan(subtotal), availableCount, allSelected: availableCount > 0 && availableCount === selectedCount });
  },
  toggleLine(event: WechatMiniprogram.TouchEvent) {
    const id = Number(event.currentTarget.dataset.id);
    const excluded = new Set(this.data.excluded);
    if (excluded.has(id)) excluded.delete(id);
    else excluded.add(id);
    this.setData({ excluded: Array.from(excluded) });
    this.renderCart();
  },
  toggleAll() {
    this.setData({ excluded: this.data.allSelected
      ? this.data.lines.filter((line) => line.available).map((line) => line.skuId)
      : [] });
    this.renderCart();
  },
  changeQuantity(event: WechatMiniprogram.TouchEvent) {
    const { id, amount } = event.currentTarget.dataset;
    const lines = readCart().map((line) => line.skuId === Number(id) ? {
      ...line,
      quantity: Math.min(maximumQuantity, Math.max(1, line.quantity + Number(amount))),
    } : line);
    writeCart(lines);
    syncCartBadge(lines);
    this.renderCart();
  },
  remove(event: WechatMiniprogram.TouchEvent) {
    const id = Number(event.currentTarget.dataset.id);
    const lines = readCart().filter((line) => line.skuId !== id);
    writeCart(lines);
    syncCartBadge(lines);
    this.setData({ excluded: this.data.excluded.filter((entry) => entry !== id) });
    this.renderCart();
  },
  async imageFailed(event: WechatMiniprogram.CustomEvent) {
    const { id, url } = event.currentTarget.dataset;
    const file = await previewImageFile(url);
    const rows = this.data.lines;
    const index = rows.findIndex(row => row.skuId === Number(id) && row.image === url);
    if (index >= 0) this.setData({ ['lines[' + index + '].image']: file === url ? '' : file });
  },
  viewProduct(event: WechatMiniprogram.TouchEvent) {
    void wx.navigateTo({ url: '/pages/product/index?id=' + Number(event.currentTarget.dataset.id) });
  },
  browse() { browseCategory(); },
  checkout() {
    if (!this.data.count || this.data.loading || this.data.error) return;
    startCheckout('cart', this.data.lines.filter((line) => line.selected));
  },
});
