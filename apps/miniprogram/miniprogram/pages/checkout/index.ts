import { api, errorMessage, session, userScope } from '../../lib/api';
import { checkoutDraft, discardCheckout, removeOrderedItems } from '../../lib/cart';
import { clearOrderRequest, clearPendingPayment, orderRequestId, pendingPayment, rememberPayment } from '../../lib/checkout-intent';
import { addressText, yuan } from '../../lib/display';
import type { Address, CustomerCoupons, Order, PriceQuote, QuoteRequest } from '../../lib/models';
import { openLogin } from '../../lib/navigation';

function quoteView(quote: PriceQuote) {
  return {
    ...quote,
    items: quote.items.map((line) => ({ ...line, total: yuan(line.priceCents * line.quantity) })),
    subtotal: yuan(quote.subtotalCents),
    discount: yuan(quote.discountCents),
    shipping: yuan(quote.shippingCents),
    total: yuan(quote.totalCents),
  };
}

interface CouponChoice {
  id: number;
  label: string;
  minSpendCents: number;
}

type PaymentParameters = Pick<WechatMiniprogram.RequestPaymentOption, 'timeStamp' | 'nonceStr' | 'package' | 'signType' | 'paySign'>;
type PaymentStart = { order: Order } | { number: string; parameters: PaymentParameters };
type PaymentState = { status: 'paid'; order: Order } | { status: 'pending' | 'closed' };

const noCoupon: CouponChoice = { id: 0, label: '不使用优惠券', minSpendCents: 0 };

Page({
  data: {
    signedIn: false,
    boundPhone: false,
    empty: false,
    loading: true,
    quoting: false,
    submitting: false,
    addressId: 0,
    address: null as Address | null,
    fullAddress: '',
    couponId: 0,
    couponIndex: 0,
    coupons: [noCoupon],
    couponLabel: '',
    quote: null as ReturnType<typeof quoteView> | null,
    loadError: '',
    couponError: '',
    submitError: '',
    quoteError: '',
    version: 0,
    quoteVersion: 0,
  },
  async onShow() {
    if (this.data.submitting) return;
    const scope = userScope();
    const previous = scope && pendingPayment(scope);
    if (previous) {
      this.setData({ submitting: true });
      try {
        if (await this.checkPayment(scope, previous.number, previous.fromCart)) return;
      } catch {
        // The customer can check again from checkout after a network failure.
      } finally {
        this.setData({ submitting: false });
      }
    }
    void this.refresh();
  },
  async refresh() {
    const version = this.data.version + 1;
    const current = session();
    const draft = checkoutDraft();
    this.setData({
      version,
      quoteVersion: this.data.quoteVersion + 1,
      signedIn: !!current,
      boundPhone: !!current?.user.phone,
      empty: !draft?.lines.length,
      loading: !!current && !!draft?.lines.length,
      quoting: false,
      loadError: '',
      couponError: '',
      quoteError: '',
      quote: null,
    });
    if (!current || !draft?.lines.length) return;
    try {
      const [addresses, couponResult] = await Promise.all([
        api<Address[]>('/addresses', { signedIn: true }),
        api<CustomerCoupons>('/coupons', { signedIn: true }).then(
          (data) => ({ data, error: '' }),
          (error: unknown) => ({ data: null, error: errorMessage(error) }),
        ),
      ]);
      if (version !== this.data.version || session()?.token !== current.token) {
        if (!session()) this.setData({ signedIn: false, loading: false });
        return;
      }
      const address = addresses.find((entry) => entry.id === this.data.addressId) ||
        addresses.find((entry) => entry.isDefault) || addresses[0] || null;
      const offers = (couponResult.data?.claimed || []).filter((coupon) => coupon.status === 'available');
      const coupons: CouponChoice[] = [noCoupon, ...offers.map((coupon) => ({
        id: coupon.id,
        label: coupon.name + ' · 减 ¥' + yuan(coupon.valueCents) +
          (coupon.minSpendCents ? '（满 ¥' + yuan(coupon.minSpendCents) + '）' : ''),
        minSpendCents: coupon.minSpendCents,
      }))];
      const couponIndex = Math.max(0, coupons.findIndex((entry) => entry.id === this.data.couponId));
      const currentCoupon = coupons[couponIndex];
      this.setData({
        address,
        addressId: address?.id || 0,
        fullAddress: address ? addressText(address) : '',
        coupons,
        couponIndex,
        couponId: currentCoupon.id,
        couponLabel: currentCoupon.label,
        couponError: couponResult.error,
        loading: false,
      });
      await this.getQuote();
    } catch (error) {
      if (version !== this.data.version) return;
      this.setData({ loading: false, signedIn: !!session(), loadError: errorMessage(error) });
    }
  },
  payload(): QuoteRequest | null {
    const draft = checkoutDraft();
    if (!draft?.lines.length || !this.data.addressId) return null;
    return {
      items: draft.lines,
      addressId: this.data.addressId,
      ...(this.data.couponId ? { couponId: this.data.couponId } : {}),
    };
  },
  async getQuote() {
    const request = this.payload();
    if (!request) return;
    const version = this.data.quoteVersion + 1;
    this.setData({ quoteVersion: version, quoting: true, quoteError: '', submitError: '' });
    try {
      const result = await api<PriceQuote>('/orders/quote', { method: 'POST', data: request, signedIn: true });
      if (version !== this.data.quoteVersion) return;
      this.setData({ quote: quoteView(result), quoting: false });
    } catch (error) {
      if (version !== this.data.quoteVersion) return;
      this.setData({ quote: null, quoting: false, signedIn: !!session(), quoteError: errorMessage(error) });
    }
  },
  login() { openLogin(true); },
  goBack() {
    if (getCurrentPages().length > 1) void wx.navigateBack();
    else void wx.switchTab({ url: '/pages/cart/index' });
  },
  selectAddress() {
    if (this.data.submitting) return;
    void wx.navigateTo({
      url: '/pages/addresses/index?select=1',
      events: {
        'address-selected': (value: { id: number }) => this.setData({ addressId: value.id }),
      },
    });
  },
  openCoupons() {
    if (this.data.submitting) return;
    void wx.navigateTo({ url: '/pages/coupons/index' });
  },
  selectCoupon(event: WechatMiniprogram.PickerChange) {
    if (this.data.submitting) return;
    const couponIndex = Number(event.detail.value);
    const coupon = this.data.coupons[couponIndex];
    if (!coupon) return;
    if (coupon.id && this.data.quote && this.data.quote.subtotalCents < coupon.minSpendCents) {
      this.setData({ submitError: '商品小计未达到此券的使用门槛。' });
      return;
    }
    this.setData({ couponIndex, couponId: coupon.id, couponLabel: coupon.label, quote: null });
    void this.getQuote();
  },
  finishOrder(scope: string, fromCart: boolean, order: Order) {
    if (scope !== userScope()) return;
    clearPendingPayment(scope);
    clearOrderRequest(scope);
    if (fromCart) removeOrderedItems(order.items);
    discardCheckout();
    void wx.redirectTo({ url: '/pages/order/index?id=' + order.id + '&placed=1' });
  },
  async checkPayment(scope: string, number: string, fromCart: boolean) {
    const state = await api<PaymentState>('/checkout/payments/' + number, { signedIn: true });
    if (scope !== userScope()) return true;
    if (state.status === 'paid') {
      this.finishOrder(scope, fromCart, state.order);
      return true;
    }
    if (state.status === 'closed') clearPendingPayment(scope);
    return false;
  },
  async submit() {
    const request = this.payload();
    const draft = checkoutDraft();
    const scope = userScope();
    if (!request || !draft || !scope || !this.data.boundPhone || !this.data.quote ||
        this.data.loading || this.data.quoting || this.data.submitting) return;
    this.setData({ submitting: true, submitError: '' });
    try {
      const previous = pendingPayment(scope);
      if (previous && await this.checkPayment(scope, previous.number, previous.fromCart)) return;
      const requestId = orderRequestId(scope, request);
      const started = await api<PaymentStart>('/checkout/payments', {
        method: 'POST',
        data: { ...request, requestId, expectedTotalCents: this.data.quote.totalCents },
        signedIn: true,
      });
      if (scope !== userScope()) return;
      if ('order' in started) {
        this.finishOrder(scope, draft.source === 'cart', started.order);
        return;
      }
      const fromCart = previous?.number === started.number ? previous.fromCart : draft.source === 'cart';
      rememberPayment(scope, { number: started.number, fromCart });
      const cashier = await new Promise<'returned' | 'cancelled' | 'failed'>((resolve) => {
        void wx.requestPayment({
          ...started.parameters,
          success: () => resolve('returned'),
          fail: (error) => resolve(/cancel/i.test(error.errMsg) ? 'cancelled' : 'failed'),
        });
      });
      const attempts = cashier === 'returned' ? 3 : 1;
      for (let i = 0; i < attempts; i += 1) {
        if (i) await new Promise(resolve => setTimeout(resolve, 900));
        if (scope !== userScope() || await this.checkPayment(scope, started.number, fromCart)) return;
      }
      const submitError = cashier === 'cancelled' ? '已取消支付，可重新付款。'
        : cashier === 'failed' ? '未能完成微信支付，请重试。'
        : '正在确认付款结果，请稍后查看「我的订单」或回到本页查询。';
      this.setData({ submitError });
    } catch (error) {
      const submitError = errorMessage(error);
      if (submitError.includes('请重新计算')) await this.getQuote();
      this.setData({ signedIn: !!session(), submitError });
    } finally {
      this.setData({ submitting: false });
    }
  },
});
