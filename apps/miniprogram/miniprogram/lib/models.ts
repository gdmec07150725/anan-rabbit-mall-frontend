export interface Sku {
  id: number;
  name: string;
  priceCents: number;
}

export interface Product {
  id: number;
  name: string;
  description: string;
  imageUrl: string;
  categoryId: number | null;
  frozen: boolean;
  recommended: boolean;
  skus: Sku[];
}

export type RichTextNode =
  | { type: 'text'; text: string }
  | { type: 'node'; name: string; attrs?: Record<string, string>; children?: RichTextNode[] };

export interface ProductDetail extends Product {
  imageUrls?: string[];
  descriptionNodes?: RichTextNode[];
}

export interface Category {
  id: number;
  name: string;
  sortOrder: number;
}

export interface ShopSettings {
  shippingFeeCents: number;
  freeShippingThresholdCents: number;
}

export interface HomePromotion {
  enabled: boolean;
  title: string;
  subtitleMode: 'shipping' | 'custom' | 'hidden';
  subtitle: string;
  buttonLabel: string;
  productId: number | null;
}

export interface HomeContent extends ShopSettings {
  promotion: HomePromotion;
  banners: Array<{ imageUrl: string; alt: string; productId: number | null }>;
}

export interface Customer {
  id: number;
  name: string;
  phone: string | null;
}

export interface Session {
  token: string;
  user: Customer;
}

export interface AddressFields {
  name: string;
  phone: string;
  province: string;
  city: string;
  district: string;
  detail: string;
  isDefault: boolean;
}

export interface Address extends AddressFields {
  id: number;
}

export interface Coupon {
  id: number;
  name: string;
  valueCents: number;
  minSpendCents: number;
  startsAt: string;
  endsAt: string;
}

export interface CustomerCoupons {
  available: Coupon[];
  claimed: Array<Coupon & { status: string }>;
}

export interface OrderLine {
  skuId: number;
  quantity: number;
}

export interface QuoteRequest {
  items: OrderLine[];
  addressId: number;
  couponId?: number;
}

export interface PriceQuote {
  items: Array<OrderLine & { productName: string; skuName: string; priceCents: number }>;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
}

export interface Order extends PriceQuote {
  id: number;
  orderNumber: string;
  status: 'pending' | 'confirmed' | 'shipped' | 'cancelled';
  createdAt: string;
  paidAt: string | null;
  refundStatus: 'requesting' | 'processing' | 'success' | 'closed' | 'abnormal' | null;
  address: Omit<AddressFields, 'isDefault'>;
  packages: Array<{ id: number; carrier: string; trackingNumber: string; shippedAt: string }>;
  couponId: number | null;
}
