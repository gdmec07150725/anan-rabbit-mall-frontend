import { previewImageFile } from '../../lib/preview-images';
import { ApiError, api, errorMessage, productImage, showError } from '../../lib/api';
import { addToCart, maximumQuantity, startCheckout } from '../../lib/cart';
import { yuan } from '../../lib/display';
import type { ProductDetail, RichTextNode, Sku } from '../../lib/models';
import { browseCategory, toggleRefresh } from '../../lib/navigation';

const richStyles: Record<string, string> = {
  p: 'margin:0 0 12px;line-height:1.7;overflow-wrap:anywhere;',
  h2: 'font-size:19px;font-weight:700;margin:16px 0 9px;',
  h3: 'font-size:16px;font-weight:700;margin:12px 0 8px;',
  img: 'display:block;width:100%;max-width:100%;height:auto;margin:8px 0 12px;',
  blockquote: 'padding-left:12px;border-left:3px solid #b9ce85;margin:0 0 12px;',
  ul: 'padding-left:24px;list-style-type:disc;',
  ol: 'padding-left:24px;list-style-type:decimal;',
};

function previewFrom(images: string[], current: string) {
  const index = images.indexOf(current);
  if (index < 0) return;
  // Start the native viewer at slot zero so it never animates through earlier photos.
  // Rotate a copy only. The product swiper keeps its original order and position.
  const urls = images.slice(index).concat(images.slice(0, index));
  void wx.previewImage({ current: urls[0], urls });
}

async function detailContent(product: ProductDetail) {
  const tasks: Promise<void>[] = [];
  const images: string[] = [];
  const original: RichTextNode[] = product.descriptionNodes ?? (product.description
    ? [{type:'node',name:'p',children:[{type:'text',text:product.description}]}] : []);
  function resolveNodes(nodes: RichTextNode[]): RichTextNode[] {
    return nodes.flatMap<RichTextNode>(node => {
      if (node.type === 'text') return [node];
      const attrs = { ...node.attrs };
      if (node.name === 'img') {
        const url = productImage(attrs.src);
        if (!url) return [];
        const index = images.indexOf(url);
        const slot = index >= 0 ? index : images.push(url) - 1;
        tasks.push(previewImageFile(url).then(file => { attrs.src = file; images[slot] = file; }));
      }
      if (richStyles[node.name]) attrs.style = richStyles[node.name];
      return [{...node, attrs, ...(node.children ? {children:resolveNodes(node.children)} : {})}];
    });
  }
  const detailNodes = resolveNodes(original);
  await Promise.all(tasks);
  return { detailNodes, detailImages: images };
}

Page({
  data: {
    id: 0,
    product: null as ProductDetail | null,
    detailNodes: [] as RichTextNode[],
    detailImages: [] as string[],
    gallery: [] as string[],
    photoIndex: 0,
    skus: [] as Array<Sku & { price: string }>,
    selectedId: 0,
    selectedPrice: '',
    quantity: 1,
    maximumQuantity,
    loading: true,
    error: '',
    missing: false,
    version: 0,
  },
  onLoad(query) { this.setData({ id: Number(query.id) || 0 }); },
  onShow() { void this.refresh(); },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  async refresh() {
    const version = this.data.version + 1;
    this.setData({ version, loading: true, error: '' });
    if (!this.data.id) {
      this.setData({ loading: false, missing: true });
      return;
    }
    try {
      const product = await api<ProductDetail>('/products/' + this.data.id);
      if (version !== this.data.version) return;
      const photos = product.imageUrls?.length ? product.imageUrls : [product.imageUrl];
      const urls = [...new Set(photos.map(productImage).filter(Boolean))];
      const [gallery, details] = await Promise.all([
        Promise.all(urls.map(previewImageFile)), detailContent(product),
      ]);
      if (version !== this.data.version) return;
      const skus = product.skus.map(sku => ({ ...sku, price: yuan(sku.priceCents) }));
      const selected = skus.find((sku) => sku.id === this.data.selectedId) || skus[0];
      const current = this.data.gallery[this.data.photoIndex];
      this.setData({
        product,
        gallery,
        photoIndex: Math.max(0, gallery.indexOf(current)),
        ...details,
        skus,
        selectedId: selected?.id || 0,
        selectedPrice: selected?.price || '',
        loading: false,
        missing: false,
      });
    } catch (error) {
      if (version !== this.data.version) return;
      if (error instanceof ApiError && error.status === 404) {
        this.setData({ product: null, gallery: [], photoIndex: 0, detailNodes: [], detailImages: [], skus: [], selectedId: 0, selectedPrice: '', loading: false, missing: true });
      } else {
        this.setData({ error: errorMessage(error), loading: false });
      }
    }
  },
  chooseSku(event: WechatMiniprogram.TouchEvent) {
    const selected = this.data.skus.find((sku) => sku.id === Number(event.currentTarget.dataset.id));
    if (selected) this.setData({ selectedId: selected.id, selectedPrice: selected.price });
  },
  changeQuantity(event: WechatMiniprogram.TouchEvent) {
    const amount = Number(event.currentTarget.dataset.amount);
    const quantity = Math.min(maximumQuantity, Math.max(1, this.data.quantity + amount));
    this.setData({ quantity });
  },
  changePhoto(event: WechatMiniprogram.SwiperChange) {
    const { current, source } = event.detail;
    if (source !== 'touch' || current < 0 || current >= this.data.gallery.length) return;
    this.setData({ photoIndex: current });
  },
  imageFailed(event: WechatMiniprogram.CustomEvent) {
    const { gallery, photoIndex } = this.data;
    const failed = gallery.indexOf(event.currentTarget.dataset.url);
    if (failed < 0) return;
    const remaining = gallery.filter((_, i) => i !== failed);
    const next = failed < photoIndex ? photoIndex - 1 : Math.min(photoIndex, remaining.length - 1);
    this.setData({ gallery: remaining, photoIndex: Math.max(0, next) });
  },
  previewPhoto(event: WechatMiniprogram.TouchEvent) {
    const urls = this.data.gallery;
    const current = event.currentTarget.dataset.url;
    const photoIndex = urls.indexOf(current);
    if (photoIndex < 0) return;
    this.setData({ photoIndex });
    previewFrom(urls, current);
  },
  tapDetailImage(event: WechatMiniprogram.CustomEvent<{ node?: { name?: string; attrs?: { src?: string } } }>) {
    const node = event.detail.node;
    const current = node?.attrs?.src;
    const urls = this.data.detailImages;
    if (node?.name === 'img' && current) previewFrom(urls, current);
  },
  previewDetailImages() {
    const urls = this.data.detailImages;
    if (urls.length) previewFrom(urls, urls[0]);
  },
  browse() { browseCategory(); },
  add() {
    const { product, selectedId, quantity, loading, error } = this.data;
    const sku = this.data.skus.find((entry) => entry.id === selectedId);
    if (!product || !sku || product.frozen || loading || error) return;
    try {
      addToCart(product, sku, quantity);
      void wx.showToast({ title: '已加入购物车', icon: 'success' });
    } catch (error) {
      showError(error);
    }
  },
  buy() {
    const { product, selectedId, quantity, loading, error } = this.data;
    if (!product || product.frozen || !selectedId || loading || error) return;
    startCheckout('buy', [{ skuId: selectedId, quantity }]);
  },
});
