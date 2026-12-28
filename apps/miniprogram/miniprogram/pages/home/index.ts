import { syncCartBadge } from '../../lib/cart';
import { previewImageFile } from '../../lib/preview-images';
import { api, errorMessage, productImage } from '../../lib/api';
import { productCard, yuan } from '../../lib/display';
import type { Category, HomeContent, HomePromotion, Product } from '../../lib/models';
import { browseCategory, toggleRefresh } from '../../lib/navigation';

type Slide = HomeContent['banners'][number] & { slot: number };
const defaultPromotion: HomePromotion = {
  enabled: true,
  title: '兔兔的\n日常好物',
  subtitleMode: 'shipping',
  subtitle: '',
  buttonLabel: '逛逛店铺',
  productId: null,
};

Page({
  data: {
    categories: [] as Category[],
    products: [] as ReturnType<typeof productCard>[],
    banners: [] as Slide[],
    promotion: defaultPromotion,
    promotionSubtitle: '',
    loading: true,
    error: '',
    loadVersion: 0,
  },
  onReady() { syncCartBadge(); },
  onShow() {
    syncCartBadge();
    void this.refresh();
  },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  async refresh() {
    const version = this.data.loadVersion + 1;
    this.setData({ loadVersion: version, loading: true, error: '' });
    const categoriesRequest = api<Category[]>('/categories').then((categories) => {
      if (version === this.data.loadVersion) this.setData({ categories });
    }).catch(() => {});
    const contentRequest = api<HomeContent>('/home-content').then(async (content) => {
      if (version !== this.data.loadVersion) return;
      const { promotion } = content;
      const shipping = content.shippingFeeCents > 0 && content.freeShippingThresholdCents > 0
        ? '商品满 ¥' + yuan(content.freeShippingThresholdCents) + ' 包邮'
        : '商品包邮';
      const promotionSubtitle = promotion.subtitleMode === 'shipping' ? shipping
        : promotion.subtitleMode === 'custom' ? promotion.subtitle : '';
      const banners = (await Promise.all(content.banners.map(async (banner, slot) => ({
        ...banner, slot, imageUrl: await previewImageFile(productImage(banner.imageUrl)),
      })))).filter(banner => banner.imageUrl);
      if (version !== this.data.loadVersion) return;
      this.setData({ banners, promotion, promotionSubtitle });
    }).catch(() => {});

    try {
      const products = await api<Product[]>('/products?view=home');
      if (version === this.data.loadVersion) this.setData({ products: products.map(productCard), loading: false });
    } catch (error) {
      if (version === this.data.loadVersion) this.setData({ loading: false, error: errorMessage(error) });
    }
    await Promise.all([categoriesRequest, contentRequest]);
  },
  openBanner(event: WechatMiniprogram.TouchEvent) {
    const id = Number(event.currentTarget.dataset.id);
    if (id > 0) void wx.navigateTo({ url: '/pages/product/index?id=' + id });
  },
  bannerImageFailed(event: WechatMiniprogram.TouchEvent) {
    const { slot, url } = event.currentTarget.dataset;
    this.setData({ banners: this.data.banners.filter(banner => banner.slot !== Number(slot) || banner.imageUrl !== url) });
  },
  openPromotion() {
    const id = this.data.promotion.productId;
    if (id) void wx.navigateTo({ url: '/pages/product/index?id=' + id });
    else browseCategory();
  },
  browse(event: WechatMiniprogram.TouchEvent) {
    browseCategory(Number(event.currentTarget.dataset.id) || 0);
  },
});
