import { apiOrigin, configuration } from './config';

// On a phone the image component can reject a LAN HTTP URL before it reaches
// our proxy. Use the same transport as the JSON API, then render a local file.
const files = new Map<string, Promise<string>>();
const prefix = 'anan-lan-photo-';
let initialized = false;

function saveImage(filename: string, data: ArrayBuffer) {
  return new Promise<string>((resolve, reject) => {
    const fs = wx.getFileSystemManager();
    const root = wx.env.USER_DATA_PATH;
    if (!initialized) {
      initialized = true;
      // Only remove our own previous preview files, never customer data.
      for (const entry of fs.readdirSync(root)) {
        if (entry.startsWith(prefix)) fs.unlinkSync(root + '/' + entry);
      }
    }
    const filePath = root + '/' + prefix + filename;
    fs.writeFile({ filePath, data, success: () => resolve(filePath), fail: reject });
  });
}

function fetchImage(url: string, filename: string) {
  return new Promise<string>((resolve, reject) => {
    wx.request<ArrayBuffer>({
      url, responseType: 'arraybuffer', dataType: 'binary', timeout: 12000,
      success({ statusCode, data }) {
        if (statusCode !== 200 || !data?.byteLength || data.byteLength > 5 * 1024 * 1024) {
          reject(new Error('图片响应异常 ' + statusCode));
          return;
        }
        resolve(saveImage(filename, data));
      },
      fail: reject,
    });
  });
}

export function previewImageFile(url: string): Promise<string> {
  const origin = configuration.deviceDebugOrigin;
  if (!origin.startsWith('http://') || !url.startsWith(origin + '/uploads/') ||
    wx.getAccountInfoSync().miniProgram.envVersion !== 'develop' || apiOrigin() !== origin) {
    return Promise.resolve(url);
  }
  const filename = url.slice(origin.length + '/uploads/'.length);
  if (!/^[a-z0-9_-]+\.(jpe?g|png|webp)$/i.test(filename)) return Promise.resolve(url);
  const existing = files.get(url);
  if (existing) return existing;
  const pending = fetchImage(url, filename).catch(error => {
    files.delete(url);
    console.warn('局域网预览图片加载失败', filename, error);
    return url;
  });
  files.set(url, pending);
  return pending;
}
