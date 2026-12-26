# web-observer-sdk

面向 Web 应用的前端监控 SDK，提供页面浏览、错误捕获、自定义事件追踪，以及可选性能监控。

## 安装

```bash
npm install web-observer-sdk
```

## 使用

```ts
import { WebMonitor } from 'web-observer-sdk';

// 初始化
WebMonitor.init({
  reportUrl: 'https://your-server.com/api/report',
  appId: 'your-app-id',
  enablePerformance: false,
  enableError: true,
  sampleRate: 1.0,
});

// 手动上报自定义事件
WebMonitor.track('button_click', { buttonName: 'login' });

// 文章标题异步加载完成后，可显式更新当前访问；不会增加访问次数
WebMonitor.setPageTitle('文章标题');

// 手动上报错误
WebMonitor.reportError(new Error('自定义错误'), { module: 'payment' });

// 销毁实例
WebMonitor.destroy();
```

## API

### WebMonitor.init(config: MonitorConfig)

初始化监控 SDK。

| 参数 | 类型 | 说明 | 默认值 |
|------|------|------|--------|
| `reportUrl` | `string` | 上报地址 | 必填 |
| `appId` | `string` | 应用 ID | 必填 |
| `enablePerformance` | `boolean` | 开启性能监控 | `false` |
| `enableError` | `boolean` | 开启错误监控 | `true` |
| `enableSoftNavigation` | `boolean` | 开启软导航监控 | `false` |
| `expectedStatusCodes` | `number[]` | 预期 HTTP 状态码；前台 `/front/` 和评论接口的 401 仍保留 | `[401, 403, 404]` |
| `sampleRate` | `number` | 采样率 (0-1) | `1.0` |
| `maxBatchSize` | `number` | 批量上报最大条数 | `10` |
| `flushInterval` | `number` | 上报间隔 (ms) | `5000` |
| `maxRetries` | `number` | 最大重试次数 | `3` |

### WebMonitor.track(eventName: string, data?: Record<string, any>)

手动上报自定义事件。

### WebMonitor.reportError(error: Error \| string, metadata?: Record<string, any>)

手动上报自定义错误。

### WebMonitor.setPageTitle(title: string)

更新当前页面访问的标题，不增加访问次数。SDK 也会监听 `document.title` 的变化，适合 SPA 文章标题异步加载。访问会话使用 `sessionStorage`，30 分钟不活动后刷新；不使用跨标签页的持久用户标识。

### WebMonitor.destroy()

销毁监控实例，停止所有收集器并刷新剩余数据。
