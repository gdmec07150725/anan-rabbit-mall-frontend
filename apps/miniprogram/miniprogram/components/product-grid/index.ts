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
    unavailableImage(event: WechatMiniprogram.CustomEvent) {
      const id = Number(event.currentTarget.dataset.id);
      const index = (this.data.products as Array<{ id: number }>).findIndex((product) => product.id === id);
      if (index >= 0) this.setData({ ['products[' + index + '].image']: '' });
    },
  },
});
