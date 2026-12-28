import { api, errorMessage, session, showError } from '../../lib/api';
import { addressText } from '../../lib/display';
import type { Address } from '../../lib/models';
import { openLogin, toggleRefresh } from '../../lib/navigation';

Page({
  data: {
    selection: false,
    loading: true,
    addresses: [] as Array<Address & { fullAddress: string }>,
    error: '',
    signedIn: false,
    deleting: 0,
    version: 0,
  },
  onLoad(query) {
    if (query.select === '1') {
      this.setData({ selection: true });
      void wx.setNavigationBarTitle({ title: '选择收货地址' });
    }
  },
  onShow() { void this.refresh(); },
  onPullDownRefresh() { toggleRefresh(() => this.refresh()); },
  async refresh() {
    const version = this.data.version + 1;
    this.setData({ version, loading: !!session(), signedIn: !!session(), error: '' });
    if (!session()) {
      this.setData({ addresses: [] });
      return;
    }
    try {
      const addresses = await api<Address[]>('/addresses', { signedIn: true });
      if (version === this.data.version) {
        this.setData({ addresses: addresses.map((address) => ({ ...address, fullAddress: addressText(address) })), loading: false });
      }
    } catch (error) {
      if (version === this.data.version) this.setData({ loading: false, error: errorMessage(error), signedIn: !!session() });
    }
  },
  login() { openLogin(); },
  add() { void wx.navigateTo({ url: '/pages/address-edit/index' }); },
  edit(event: WechatMiniprogram.TouchEvent) {
    void wx.navigateTo({ url: '/pages/address-edit/index?id=' + Number(event.currentTarget.dataset.id) });
  },
  choose(event: WechatMiniprogram.TouchEvent) {
    const id = Number(event.currentTarget.dataset.id);
    if (this.data.selection && !this.data.deleting) {
      this.getOpenerEventChannel().emit?.('address-selected', { id });
      void wx.navigateBack();
    }
  },
  async remove(event: WechatMiniprogram.TouchEvent) {
    if (this.data.deleting) return;
    const id = Number(event.currentTarget.dataset.id);
    this.setData({ deleting: id });
    try {
      const response = await wx.showModal({
        title: '删除收货地址？',
        content: '已提交订单的收货信息会保留。',
        confirmText: '删除',
        confirmColor: '#993C4A',
      });
      if (!response.confirm) return;
      await api('/addresses/' + id, { method: 'DELETE', signedIn: true });
      await this.refresh();
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ deleting: 0 });
    }
  },
});
