import { createServer, request } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';

const wifi = process.argv[2] || 'en1';
const lan = networkInterfaces()[wifi]?.find(entry => entry.family === 'IPv4' &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address));
if (!lan) throw new Error('未找到 Wi-Fi 内网 IPv4 地址，请检查连接或指定网卡，例如 npm run dev:phone -- en0');
const {address} = lan;
const origin = 'http://' + address + ':3111';
const config = new URL('../apps/miniprogram/miniprogram/lib/config.ts', import.meta.url);

const getPaths = new Set([
  '/api/categories', '/api/home-content', '/api/products', '/api/settings',
  '/api/me', '/api/coupons', '/api/addresses', '/api/orders',
]);
const postPaths = new Set([
  '/api/auth/wechat', '/api/me/nickname', '/api/me/phone', '/api/addresses', '/api/orders/quote', '/api/orders',
]);
const addressPath = /^\/api\/addresses\/[1-9][0-9]*$/;

function allowed(method, path) {
  if (method === 'GET') {
    return getPaths.has(path)
      || /^\/api\/(?:products|orders)\/[1-9][0-9]*$/.test(path)
      || /^\/uploads\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(path);
  }
  if (method === 'POST') {
    return postPaths.has(path) || /^\/api\/coupons\/[1-9][0-9]*\/claim$/.test(path);
  }
  return (method === 'PUT' || method === 'DELETE') && addressPath.test(path);
}

const numberAddress = (ip) => ip.split('.').reduce((number, part) => (number << 8) | Number(part), 0);
const mask = numberAddress(lan.netmask);
const network = numberAddress(lan.address) & mask;
const neighbor = (ip) => typeof ip === 'string' && (numberAddress(ip) & mask) === network;

const server = createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
  const source = req.socket.remoteAddress === address ? '本机' : '局域网';
  let route = '未放行';
  res.once('finish', () => {
    console.log(new Date().toLocaleTimeString(), source, req.method, route, res.statusCode);
  });
  if (!neighbor(req.socket.remoteAddress) || !req.url?.startsWith('/') || req.url.startsWith('//')) {
    res.writeHead(403).end();
    return;
  }
  if (req.headers.host !== address + ':3111') {
    res.writeHead(403).end();
    return;
  }
  const { pathname, search } = new URL(req.url, 'http://127.0.0.1');
  if (!allowed(req.method, pathname)) {
    res.writeHead(404).end();
    return;
  }

  // Keep query strings, IDs, filenames and credentials out of debug logs.
  route = pathname.startsWith('/uploads/') ? '/uploads' : pathname.replace(/\/[0-9]+/g, '/:id');
  let size = 0;
  const body = [];
  req.on('data', chunk => {
    size += chunk.length;
    if (size <= 8192) body.push(chunk);
    else if (!res.writableEnded) res.writeHead(413).end();
  });
  req.on('end', () => {
    if (res.writableEnded) return;
    const headers = {};
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    if (size) {
      headers['content-type'] = req.headers['content-type'] ?? 'application/json';
      headers['content-length'] = size;
    }
    const upstream = request({
      hostname: '127.0.0.1', port: 3100, method: req.method, path: pathname + search, headers, timeout: 12000,
    }, response => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      if (!res.writableEnded) res.end();
    });
    res.on('close', () => upstream.destroy());
    upstream.end(size ? Buffer.concat(body) : undefined);
  });
})
  .on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? '3111 端口已被占用，请检查是否已启动手机代理。' : error.message);
    process.exitCode = 1;
  })
  .listen(3111, address, () => {
    // Only switch the development endpoint after we have successfully bound the port.
    const source = readFileSync(config, 'utf8');
    const field = /deviceDebugOrigin: '[^']*'/;
    if (!field.test(source)) throw new Error('未找到 deviceDebugOrigin 配置');
    const updated = source.replace(field, "deviceDebugOrigin: '" + origin + "'");
    if (source !== updated) writeFileSync(config, updated);
    console.log('手机浏览器测试地址：' + origin + '/api/products');
    console.log('请在微信开发者工具重新编译、预览并扫码。按 Ctrl+C 停止代理。');
    // Don't expose the local API on another Wi-Fi network without an explicit restart.
    const monitor = setInterval(() => {
      if (networkInterfaces()[wifi]?.some(item => item.address === address && item.netmask === lan.netmask)) return;
      console.error('Wi-Fi 已断开或地址改变，手机代理已停止。请在可信网络下重新运行 npm run dev:phone，再预览扫码。');
      server.close();
      server.closeAllConnections();
    }, 5000);
    server.once('close', () => clearInterval(monitor));
  });
