# 安安家的兔毛 · 前端
- `apps/admin` 是 React、Ant Design、TypeScript、Vite 管理后台。
- `apps/miniprogram` 是微信原生小程序，使用 TypeScript、WXML 和 WXSS。

## 本地启动
使用 Node.js 24 执行 `npm ci`，另行启动后端接口 http://127.0.0.1:3100。运行 `npm run dev` 后打开 http://127.0.0.1:5173，使用商家账号和密码登录。本地默认账号为 `admin`，密码为 `123456`。Vite 将业务 API 和上传资源转发给后端。

微信开发者工具导入 `apps/miniprogram` 并启用本地调试，在开发版联调本机后端。正式环境需在 `project.config.json` 填写 AppID，在 `miniprogram/lib/config.ts` 配置 `productionOrigin`，并关闭本地体验入口、配置合法域名。真机无法访问桌面机器自身的 127.0.0.1。

## 微信开发者工具导入
推荐导入 `apps/miniprogram`，该目录的 `project.config.json` 已配置原生 TypeScript 和小程序源码目录。如果已导入整个前端工程，根目录的本机 `project.config.json` 需设置 `miniprogramRoot` 为 `apps/miniprogram/miniprogram/`，`setting.useCompilerPlugins` 为 `["typescript"]`，并保留已选择的 AppID。修改后在开发者工具重新打开项目再编译。

本机模拟器联调使用 `developmentOrigin`（默认 `http://127.0.0.1:3100`），在当前项目的本地设置中关闭合法域名校验。测试正式微信登录时，同时在后端的 `.env.wechat.local` 填写相同 AppID 和 AppSecret。体验版和正式版使用配置在 `productionOrigin` 的 HTTPS 接口，并需配置请求合法域名。

### 手机扫码预览本地开发版

在可信 Wi-Fi 下启动本机后端，另开终端在前端根目录运行 `npm run dev:phone` 并保持运行。脚本读取这台 Mac 的 Wi-Fi 网卡 en1（其他网卡可用 `npm run dev:phone -- en0` 指定），在局域网地址的 3111 端口转发允许的商城接口和图片，并更新 `deviceDebugOrigin`。管理接口和支付接口不转发。HTTP 仅供本地调试，避免使用敏感数据。

先用手机浏览器打开命令输出的商品列表地址，再在开发者工具重新编译、预览并扫码。换网或地址改变后按 Ctrl+C 停止代理，再重新运行并扫码。

## 构建
`npm run build` 构建网页后台并检查小程序 TypeScript。`npm test` 运行小程序下单重试回归测试。网页静态文件位于 `apps/admin/dist`，部署时配置同源反代 `/api`、`/uploads`。
