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

function detailContent(product: ProductDetail) {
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
        attrs.src = url;
        if (!images.includes(url)) images.push(url);
      }
      if (richStyles[node.name]) attrs.style = richStyles[node.name];
      return [{...node, attrs, ...(node.children ? {children:resolveNodes(node.children)} : {})}];
    });
  }
  return { detailNodes: resolveNodes(original), detailImages: images };
}

Page({
  data: {
    id: 0,
    product: null as ProductDetail | null,
    detailNodes: [] as RichTextNode[],
    detailImages: [] as string[],
    image: '',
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
      const skus = product.skus.map(sku => ({ ...sku, price: yuan(sku.priceCents) }));
      const selected = skus.find((sku) => sku.id === this.data.selectedId) || skus[0];
      this.setData({
        product,
        image: productImage(product.imageUrl),
        ...detailContent(product),
        skus,
        selectedId: selected?.id || 0,
        selectedPrice: selected?.price || '',
        loading: false,
        missing: false,
      });
    } catch (error) {
      if (version !== this.data.version) return;
      if (error instanceof ApiError && error.status === 404) {
        this.setData({ product: null, detailNodes: [], detailImages: [], skus: [], selectedId: 0, selectedPrice: '', loading: false, missing: true });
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
  imageFailed() { this.setData({ image: '' }); },
  previewDetailImages() {
    const urls = this.data.detailImages;
    if (urls.length) void wx.previewImage({ current: urls[0], urls });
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
