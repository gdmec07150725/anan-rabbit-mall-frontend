import { apiOrigin } from './config';
import type { Customer, Session } from './models';

function storageKey() { return 'anan/session/v1/' + apiOrigin(); }

export function session(): Session | null {
  const existing = wx.getStorageSync<Session | undefined>(storageKey());
  return existing?.token ? existing : null;
}

export function saveSession(value: Session) {
  wx.setStorageSync(storageKey(), value);
}

export function clearSession() {
  wx.removeStorageSync(storageKey());
}

export function updateCustomer(user: Customer) {
  const current = session();
  if (current?.user.id === user.id) saveSession({ token: current.token, user });
}

export function userScope() {
  const current = session();
  return current ? apiOrigin() + ':' + current.user.id : '';
}

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '暂时无法完成操作，请重试。';
}

export function showError(error: unknown) {
  void wx.showModal({ title: '操作未完成', content: errorMessage(error), showCancel: false });
}

export function api<T>(
  path: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; data?: object; signedIn?: boolean } = {},
): Promise<T> {
  const origin = apiOrigin();
  if (!origin) return Promise.reject(new ApiError(0, '店铺接口尚未配置，请联系店主。'));
  const token = options.signedIn ? session()?.token : undefined;
  if (options.signedIn && !token) {
    return Promise.reject(new ApiError(401, '请先登录。'));
  }

  return new Promise<T>((resolve, reject) => {
    wx.request({
      url: origin + '/api' + path,
      method: options.method || 'GET',
      data: options.data,
      timeout: 12000,
      header: token ? { Authorization: 'Bearer ' + token } : {},
      success(response) {
        const { statusCode, data } = response;
        if (statusCode >= 200 && statusCode < 300) {
          resolve(data as T);
          return;
        }
        if (statusCode === 401 && token && session()?.token === token) {
          clearSession();
          reject(new ApiError(401, '登录已失效，请重新登录。'));
          return;
        }
        const message = (data as { message?: unknown } | null)?.message;
        const details = Array.isArray(message) ? message.join('；') : message;
        reject(new ApiError(statusCode, typeof details === 'string' && statusCode < 500
          ? details
          : '服务暂时不可用，请稍后重试。'));
      },
      fail(error) {
        if (origin.startsWith('http://') && wx.getAccountInfoSync().miniProgram.envVersion === 'develop') {
          const reason = error.errMsg?.replace(/^request:fail\s*/, '').slice(0, 120);
          reject(new ApiError(0, '开发版连接失败 ' + origin + (reason ? '（' + reason + '）' : '')));
          return;
        }
        reject(new ApiError(0, '连接失败，请检查网络后重试。'));
      },
    });
  });
}

export function productImage(url: string | null | undefined) {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return url.startsWith('/') && !url.startsWith('//') ? apiOrigin() + url : '';
}
