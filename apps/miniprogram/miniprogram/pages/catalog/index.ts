import { syncCartBadge } from '../../lib/cart';
import { api, errorMessage } from '../../lib/api';
import { productCard } from '../../lib/display';
import type { Category, Product } from '../../lib/models';
import { takeCategory } from '../../lib/navigation';

const allProducts = { id: 0, name: '全部商品', sortOrder: 0 };

Page({
  data: {
    filters: [allProducts] as Category[],
    selected: 0,
    selectedName: allProducts.name,
    categoryTarget: '',
    resultTarget: '',
    products: [] as ReturnType<typeof productCard>[],
    loading: true,
    refreshing: false,
    error: '',
    categoryError: '',
    loadVersion: 0,
  },
  onReady() { syncCartBadge(); },
  onShow() {
    syncCartBadge();
    const category = takeCategory();
    if (category !== null) {
      if (category !== this.data.selected) this.setSelection(category);
      this.setData({ categoryTarget: '' });
    }
    void this.loadCategories().then(() => {
      if (category !== null) this.setData({ categoryTarget: 'catalog-category-' + this.data.selected });
    });
    void this.refresh();
  },
  async pullToRefresh() {
    if (this.data.refreshing) return;
    this.setData({ refreshing: true });
    try {
      await Promise.all([this.loadCategories(), this.refresh()]);
    } finally {
      this.setData({ refreshing: false });
    }
  },
  async loadCategories() {
    this.setData({ categoryError: '' });
    try {
      const filters = [allProducts, ...await api<Category[]>('/categories')];
      const active = filters.find(({ id }) => id === this.data.selected);
      this.setData({ filters, selectedName: active?.name ?? allProducts.name });
      if (!active) {
        this.setSelection(0);
        await this.refresh();
      }
    } catch (error) {
      this.setData({ categoryError: errorMessage(error) });
    }
  },
  selectCategory(event: WechatMiniprogram.TouchEvent) {
    const selected = Number(event.currentTarget.dataset.id);
    if (selected === this.data.selected || !this.data.filters.some(({ id }) => id === selected)) return;
    this.setSelection(selected);
    void this.refresh();
  },
  setSelection(selected: number) {
    const active = this.data.filters.find(({ id }) => id === selected);
    this.setData({
      selected, selectedName: active?.name ?? '商品', products: [], loading: true, error: '', resultTarget: '',
    }, () => this.setData({ resultTarget: 'catalog-start' }));
  },
  async refresh() {
    const version = this.data.loadVersion + 1;
    this.setData({ loadVersion: version, loading: true, error: '' });
    try {
      const selected = this.data.selected;
      const products = await api<Product[]>('/products?view=category' + (selected ? '&categoryId=' + selected : ''));
      if (version === this.data.loadVersion) this.setData({ products: products.map(productCard), loading: false });
    } catch (error) {
      if (version === this.data.loadVersion) this.setData({ error: errorMessage(error), loading: false });
    }
  },
});
