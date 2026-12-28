import { previewImageFile } from '../../lib/preview-images';
Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    products: { type: Array, value: [] },
    layout: { type: String, value: 'grid' },
  },
  methods: {
    openProduct(event: WechatMiniprogram.TouchEvent) {
      const id = Number(event.currentTarget.dataset.id);
      void wx.navigateTo({ url: '/pages/product/index?id=' + id });
    },
    async unavailableImage(event: WechatMiniprogram.CustomEvent) {
      const { id, url } = event.currentTarget.dataset;
      const file = await previewImageFile(url);
      const rows = this.data.products as Array<{ id: number; image: string }>;
      const index = rows.findIndex(row => row.id === Number(id) && row.image === url);
      if (index >= 0) this.setData({ ['products[' + index + '].image']: file === url ? '' : file });
    },
  },
});
