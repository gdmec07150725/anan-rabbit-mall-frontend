# 安安家的兔毛 · 前端
- `apps/admin` 是 React、Ant Design、TypeScript、Vite 管理后台。
- `apps/miniprogram` 是微信原生小程序，使用 TypeScript、WXML 和 WXSS。

## 本地启动
使用 Node.js 24 执行 `npm ci`，另行启动后端接口 http://127.0.0.1:3100。运行 `npm run dev` 后打开 http://127.0.0.1:5173，使用商家账号和密码登录。本地默认账号为 `admin`，密码为 `123456`。Vite 将业务 API 和上传资源转发给后端。

微信开发者工具导入 `apps/miniprogram` 并启用本地调试，在开发版联调本机后端。正式环境需在 `project.config.json` 填写 AppID，在 `miniprogram/lib/config.ts` 配置 `productionOrigin`，并关闭本地体验入口、配置合法域名。真机无法访问桌面机器自身的 127.0.0.1。

## 微信开发者工具导入
推荐导入 `apps/miniprogram`，该目录的 `project.config.json` 已配置原生 TypeScript 和小程序源码目录。如果已导入整个前端工程，根目录的本机 `project.config.json` 需设置 `miniprogramRoot` 为 `apps/miniprogram/miniprogram/`，`setting.useCompilerPlugins` 为 `["typescript"]`，并保留已选择的 AppID。修改后在开发者工具重新打开项目再编译。

本机模拟器联调使用 `developmentOrigin`（默认 `http://127.0.0.1:3100`），在当前项目的本地设置中关闭合法域名校验。测试正式微信登录时，同时在后端的 `.env.wechat.local` 填写相同 AppID 和 AppSecret。手机预览须使用手机可访问的 HTTPS 接口，再为对应环境配置 API 地址及请求合法域名。

## 构建
`npm run build` 构建网页后台并检查小程序 TypeScript。`npm test` 运行小程序下单重试回归测试。网页静态文件位于 `apps/admin/dist`，部署时配置同源反代 `/api`、`/uploads`。
