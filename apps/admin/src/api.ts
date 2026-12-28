import { ImageUploadError, prepareImage } from './imageUpload';

export const productImageTypes = 'image/jpeg,image/png,image/webp';

export type Category = { id: number; name: string; sortOrder: number };
export type Sku = { id: number; name: string; priceCents: number };

export type Product = {
  id: number;
  name: string;
  description: string;
  descriptionHtml?: string;
  imageUrl: string;
  imageUrls?: string[];
  categoryId: number;
  published: boolean;
  frozen: boolean;
  homeOrder: number;
  categoryOrder: number;
  recommended: boolean;
  skus: Sku[];
};

export type Group = { id: number; name: string };
export type Customer = {
  id: number;
  name: string;
  phone: string | null;
  groupId: number | null;
  groupName: string | null;
  createdAt: string;
};
export type CustomerDetail = Customer & { orders: Order[] };

export type Coupon = {
  id: number;
  groupId: number;
  name: string;
  valueCents: number;
  minSpendCents: number;
  startsAt: string;
  endsAt: string;
  quantity: number;
  active: boolean;
  claimedCount: number;
};

export const statusLabels = {
  pending: '待确认',
  confirmed: '待发货',
  shipped: '已发货',
  cancelled: '已取消',
} as const;
export type OrderStatus = keyof typeof statusLabels;

export type OrderItem = {
  skuId: number;
  productName: string;
  skuName: string;
  priceCents: number;
  quantity: number;
};

export type Parcel = { id: number; carrier: string; trackingNumber: string; shippedAt: string };
export type OrderAmounts = { subtotalCents: number; discountCents: number; shippingCents: number; totalCents: number };
export const refundLabels = {
  requesting: '退款待确认', processing: '退款处理中', success: '已退款', closed: '退款已关闭', abnormal: '退款异常',
} as const;
export type RefundStatus = keyof typeof refundLabels;
export type OrderAuditSnapshot = Partial<OrderAmounts> & { items?: OrderItem[]; packages?: Parcel[]; status?: OrderStatus; refundStatus?: RefundStatus };
export type OrderAuditEntry = {
  id: number;
  action: string;
  actorAccount?: string | null;
  createdAt: string;
  before: OrderAuditSnapshot;
  after: OrderAuditSnapshot;
};
export type Address = {
  name: string; phone: string; province: string; city: string; district: string; detail: string;
};

export type Order = OrderAmounts & {
  id: number;
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  wechatPaid: boolean;
  wechatShippingSyncedAt: string | null;
  refundStatus: RefundStatus | null;
  items: OrderItem[];
  address: Address;
  packages: Parcel[];
  couponId: number | null;
  customerId: number;
  customerName: string;
  customerPhone: string | null;
  audit?: OrderAuditEntry[];
};

export type DayStats = { date: string; orderCount: number; totalCents: number };
export type DateRange = { from: string; to: string };
export type Reports = {
  summary: Pick<DayStats, 'orderCount' | 'totalCents'>;
  days: DayStats[];
};

export type ShopSettings = { shippingFeeCents: number; freeShippingThresholdCents: number };
export type HomePromotion = {
  enabled: boolean;
  title: string;
  subtitleMode: 'shipping' | 'custom' | 'hidden';
  subtitle: string;
  buttonLabel: string;
  productId: number | null;
};
export type HomeBanner = { imageUrl: string; alt: string; productId: number | null; enabled: boolean };
export type HomeSettingsData = ShopSettings & { revision: number; promotion: HomePromotion; banners: HomeBanner[] };

type Query = Record<string, string | number | boolean | null | undefined>;

export function query(path: string, filters: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return params.size ? path + '?' + params.toString() : path;
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export type AdminSession = {username: string};
export type SignInCredentials = {username: string; password: string};

export function createApi(onUnauthorized?: () => void) {
  async function request(path: string, method = 'GET', data?: unknown, signal?: AbortSignal) {
    const headers = new Headers();
    const multipart = data instanceof FormData;
    if (data !== undefined && !multipart) headers.set('Content-Type', 'application/json');
    const response = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers,
      body: multipart ? data : data === undefined ? undefined : JSON.stringify(data),
      signal,
    });
    if (response.ok) return response;

    const fallback = response.status >= 500 ? '服务暂时不可用，请稍后重试。' : '操作失败，请重试。';
    const payload: { message?: string | string[] } = await response.json().catch(() => ({}));
    if (response.status === 401 || response.status === 403) onUnauthorized?.();
    const message = Array.isArray(payload.message) ? payload.message.join('；') : payload.message || fallback;
    throw new ApiError(response.status, message);
  }

  return {
    async get<T>(path: string, signal?: AbortSignal): Promise<T> {
      const response = await request(path, 'GET', undefined, signal);
      return response.json() as Promise<T>;
    },
    async write<T = void>(path: string, method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', data?: unknown, signal?: AbortSignal): Promise<T> {
      const response = await request(path, method, data, signal);
      const content = await response.text();
      return content ? JSON.parse(content) as T : undefined as T;
    },
    async download(path: string) {
      return (await request(path)).blob();
    },
  };
}

export type Api = ReturnType<typeof createApi>;

export async function uploadProductImage(api: Api, file: File) {
  const data = new FormData();
  data.set('image', await prepareImage(file));
  try {
    const result = await api.write<{ url: string }>('/admin/images', 'POST', data);
    if (!result?.url) throw new ImageUploadError('上传服务未返回图片地址，请重试。');
    return result.url;
  } catch (error) {
    if (error instanceof ApiError && error.status === 413) {
      throw new ImageUploadError('图片超过上传服务的大小限制，请缩小后重试。');
    }
    if (error instanceof SyntaxError) throw new ImageUploadError('上传服务返回异常，请稍后重试。');
    if (error instanceof TypeError) throw new ImageUploadError('图片传输中断，请检查网络后重新上传。');
    throw error;
  }
}

const moneyFormat = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function money(cents: number) {
  return '¥' + moneyFormat.format(cents / 100);
}

const storeTimeZone = 'Asia/Shanghai';
const localDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: storeTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const localTimeFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: storeTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function localDate(date: Date) {
  return localDateFormat.format(date);
}

export function localDateTime(value: string | Date) {
  return localTimeFormat.format(new Date(value)).replace(' ', 'T');
}

export function storeTimestamp(value: string, original?: string) {
  if (original && localDateTime(original) === value) return original;
  return new Date(value + '+08:00').toISOString();
}

export function displayDate(value: string) {
  return localDateTime(value).replace('T', ' ');
}

export function recentDays(days: number): DateRange {
  const today = localDate(new Date());
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { from: start.toISOString().slice(0, 10), to: today };
}

export function chartDays(days: DayStats[], range: DateRange) {
  const start = Date.parse(range.from);
  const end = Date.parse(range.to);
  const dayMs = 86_400_000;
  const length = (end - start) / dayMs + 1;
  if (length > 90) return days.slice().sort((a, b) => a.date.localeCompare(b.date));

  const recorded = new Map(days.map(day => [day.date, day]));
  return Array.from({ length }, (_, index) => {
    const date = new Date(start + index * dayMs).toISOString().slice(0, 10);
    return recorded.get(date) ?? { date, orderCount: 0, totalCents: 0 };
  });
}

export function errorText(error: unknown) {
  return error instanceof ApiError || error instanceof ImageUploadError ? error.message : '无法连接到业务服务，请检查连接后重试。';
}
