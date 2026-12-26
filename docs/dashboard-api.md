# Dashboard API

以下接口需携带 `Authorization: Bearer <token>`。返回格式为 `{ code, message, data }`。

## 公共参数

| 参数 | 说明 |
|---|---|
| `startDate` | 开始日期，`YYYY-MM-DD`；默认最近 7 天的第一天 |
| `endDate` | 结束日期，`YYYY-MM-DD`；默认今天 |
| `scope` | `front`（默认）、`admin`、`all`；按页面路径识别，历史数据也适用 |
| `granularity` | `hour` / `day`；单日显示 24 小时，多日显示每日（自动补齐空日期） |

## 概览

`GET /dashboard/overview?startDate=2026-12-01&endDate=2026-12-07&scope=front`

- `today.pv`：所选范围内页面访问次数
- `today.uv`：所选范围内访问会话数，不等同独立用户
- `today.errorCount`：所选范围内去重后的实际错误次数
- `today.topPages`：`{ url, title, count }[]`，按访问次数排序
- `today.browserDistribution` / `today.deviceDistribution`：所选范围内按页面访问统计
- `trend`：`{ dateList, pvData, uvData, errorCountData }`，访问和错误各自独立显示
- `uptime`：近 24 小时可用率；没有检测记录时为 `null`
- `latestErrors`：最新错误聚合

## 流量

`GET /dashboard/traffic?startDate=2026-12-01&endDate=2026-12-07&scope=front`

- `trend`：`{ dateList, pvData, uvData }`
- `topPages`：`{ url, title, count }[]`
- `hourlyDistribution`：24 个小时的访问次数
- `visitors`：按会话聚合，包含 `sessionId`、`ip`、`country`、`province`、`city`、`isp`、`userAgent`、`firstSeen`、`createTime`、`url`、`title`、`referrer`、`count`。归属地只代表 IP，不能代表真实位置。

`GET /dashboard/visitors/:sessionId?startDate=2026-12-01&endDate=2026-12-07&scope=front`

返回该会话在日期和范围内的页面访问轨迹：`{ id, url, title, referrer, createTime }[]`。

## 错误

`GET /dashboard/errors?startDate=2026-12-01&endDate=2026-12-07&scope=front`

- `trend`：`{ dateList, errorCountData, jsErrorCountData, promiseErrorCountData, resourceErrorCountData, ajaxErrorCountData, networkErrorCountData, otherErrorCountData }`
- `list`：按错误类别及标准化消息/资源聚合，包含 `id`、`errorType`、`message`、`lastSeen`、`count`、`affectedPages`、`url`、`resourceUrl`
- 401 的后台/认证响应、403 和 404 默认不计入系统错误；前台公开接口或评论接口的 401 保留。重复的 Ajax / Promise HTTP 错误不会重复计数。

`GET /dashboard/errors/:id` 返回原始错误详情。

## 可用性

`GET /dashboard/uptime?startDate=2026-12-01&endDate=2026-12-07`

- `uptime24h`：所选时间范围的可用率（保留旧字段名）；没有记录时为 `null`
- `responseTrend`：单日按小时、多日按天；没有检测数据的点为 `null`
- `dailyStatus`：所选日期内逐日状态
- `sslExpiry`：最新证书到期时间
- `failureRecords`：所选时间内的失败检测

不传日期时兼容旧行为：近 24 小时可用率和近 30 天状态。可用性是服务端探测，不区分前后台。

## 兼容接口

`GET /dashboard/performance` 仍保留给旧客户端读取历史数据；Dashboard 不再展示，SDK 默认关闭性能采集。
