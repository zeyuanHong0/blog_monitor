# blog_monitor

一个面向博客的访问与错误监控 monorepo，包含监控 SDK、React 封装、服务端接口和管理后台。

## 项目结构

- `packages/sdk`：Web 监控 SDK
- `packages/sdk-react`：React 错误边界封装
- `packages/server`：NestJS 数据接收与管理接口
- `packages/dashboard`：React + Vite 管理后台

## 安装

```bash
npm install
```

## 开发

分别进入对应包目录启动：

```bash
# 服务端
cd packages/server
npm run start:dev

# 管理后台
cd packages/dashboard
npm run dev
```

## Docker 部署服务端

只构建 NestJS 服务端；MySQL 和 Dashboard 不包含在镜像内。

在仓库根目录构建并推送（替换版本号）：

```bash
docker login
docker buildx build --platform linux/amd64 \
  -t hongzeyuan/zheliyuan-monitor-server:v1.0.1 --push .
```

服务器放置 `compose.yaml` 和现有 `.env`，设置 `IMAGE_NAME`、`IMAGE_TAG`，然后执行：

```bash
docker compose pull server
docker compose up -d server
curl -f http://127.0.0.1:3006/monitorApi/hello
```

## 说明

- 根目录使用 npm workspaces 管理子包
- 监控数据默认由前端 SDK 上报到服务端，再由后台查看和分析
- Dashboard 支持前台、后台切换和日期筛选；可用性不区分前后台。
- 流量展示访问次数、访问会话数、IP 归属地、来源和访问轨迹；会话不等同独立用户。
- 错误默认聚合，预期的 401/403/404 不计为系统错误；性能采集默认关闭。
