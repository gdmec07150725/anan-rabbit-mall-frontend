import { api, errorMessage, session } from '../../lib/api';
import type { Address, AddressFields } from '../../lib/models';
import { backToPrevious, openLogin } from '../../lib/navigation';

const phoneError = '联系电话必须为11位数字。';

Page({
  data: {
    id: 0,
    name: '',
    phone: '',
    region: [] as string[],
    detail: '',
    isDefault: false,
    loaded: false,
    loading: false,
    saving: false,
    error: '',
    loadError: '',
    signedIn: false,
  },
  onLoad(query) {
    const id = Number(query.id) || 0;
    this.setData({ id });
    void wx.setNavigationBarTitle({ title: id ? '编辑地址' : '添加地址' });
  },
  onShow() {
    this.setData({ signedIn: !!session() });
    if (session() && !this.data.loaded) void this.refresh();
  },
  async refresh() {
    const id = this.data.id;
    if (!id) {
      this.setData({ loaded: true });
      return;
    }
    this.setData({ loading: true, loadError: '' });
    try {
      const addresses = await api<Address[]>('/addresses', { signedIn: true });
      const address = addresses.find((entry) => entry.id === id);
      if (!address) throw new Error('该地址已删除或无法读取。');
      this.setData({
        name: address.name,
        phone: address.phone,
        region: [address.province, address.city, address.district],
        detail: address.detail,
        isDefault: address.isDefault,
        loaded: true,
      });
    } catch (error) {
      this.setData({ loadError: errorMessage(error), signedIn: !!session() });
    } finally {
      this.setData({ loading: false });
    }
  },
  login() { openLogin(); },
  nameChange(event: WechatMiniprogram.Input) { this.setData({ name: event.detail.value }); },
  phoneChange(event: WechatMiniprogram.Input) {
    const phone = event.detail.value.replace(/\D/g, '').slice(0, 11);
    this.setData({ phone, error: this.data.error === phoneError ? '' : this.data.error });
    return phone;
  },
  detailChange(event: WechatMiniprogram.Input) { this.setData({ detail: event.detail.value }); },
  regionChange(event: WechatMiniprogram.CustomEvent<{ value: string[] }>) { this.setData({ region: event.detail.value }); },
  defaultChange(event: WechatMiniprogram.SwitchChange) { this.setData({ isDefault: event.detail.value }); },
  async save() {
    if (this.data.saving || !this.data.loaded) return;
    const [province, city, district = ''] = this.data.region;
    const address: AddressFields = {
      name: this.data.name.trim(),
      phone: this.data.phone,
      province,
      city,
      district,
      detail: this.data.detail.trim(),
      isDefault: this.data.isDefault,
    };
    const error = !address.name ? '请输入收货人姓名。'
      : !/^\d{11}$/.test(address.phone) ? phoneError
      : !province || !city ? '请选择所在地区。'
      : !address.detail ? '请输入街道、门牌号等详细地址。' : '';
    if (error) {
      this.setData({ error });
      return;
    }
    this.setData({ saving: true, error: '' });
    try {
      const path = '/addresses' + (this.data.id ? '/' + this.data.id : '');
      await api<Address>(path, { method: this.data.id ? 'PUT' : 'POST', signedIn: true, data: address });
      void wx.showToast({ title: '地址已保存', icon: 'success' });
      backToPrevious();
    } catch (failure) {
      this.setData({ error: errorMessage(failure), signedIn: !!session() });
    } finally {
      this.setData({ saving: false });
    }
  },
});
