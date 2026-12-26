import { useEffect, useMemo, useState } from "react";
import { Table, Skeleton, Alert } from "antd";
import dayjs from "dayjs";

import { getTraffic, getVisitor } from "@/api/traffic";
import type {
  TrafficData,
  TopPage,
  VisitorsData,
  VisitorVisit,
} from "@/api/traffic/types";
import { useDateFilterSessionStorage } from "@/hooks/useDateFilterSessionStorage";
import { useMonitorFilters } from "@/store/monitorFiltersStore";
import { toDateParams } from "@/utils/dateRange";

import styles from "./index.module.scss";
import { LineChart, BarChart } from "@/components/Charts";

const SKELETON_ROWS: any[] = Array.from({ length: 5 }, (_, i) => ({
  url: `__skeleton__${i}`,
  sessionId: `__skeleton__${i}`,
}));

const buildTopPagesColumns = (loading: boolean) => [
  {
    title: "排名",
    key: "rank",
    width: 60,
    render: (_: TopPage, __: TopPage, index: number) =>
      loading ? (
        <Skeleton.Input size="small" active />
      ) : (
        <span>{index + 1}</span>
      ),
  },
  {
    title: "页面",
    dataIndex: "url",
    render: (val: string, record: TopPage) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{record.title || val}</span>
      ),
  },
  {
    title: "访问次数",
    dataIndex: "count",
    width: 90,
    render: (val: number) =>
      loading ? <Skeleton.Input size="small" active /> : <span>{val}</span>,
  },
];

const parseUA = (ua?: string) => {
  const [browser = "未知浏览器", os = "未知系统"] = (ua ?? "").split("|");
  return { browser, os };
};
const visitorsColumns = (loading: boolean) => [
  {
    title: "IP",
    dataIndex: "ip",
    render: (val: string) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{val}</span>
      ),
  },
  {
    title: "IP 归属地",
    dataIndex: "location",
    render: (_: string, record: VisitorsData) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <div>
          <span>
            {[record.country, record.province, record.city]
              .filter((item) => item && item !== "0")
              .join(" / ") || "未知地点"}
          </span>
          <span style={{ display: "block", fontSize: 12, color: "#8c8c8c" }}>
            {record.isp && record.isp !== "0" ? record.isp : "未知网络"}
          </span>
        </div>
      ),
  },
  {
    title: "浏览器",
    dataIndex: "browser",
    render: (_: string, record: VisitorsData) => {
      const { browser } = parseUA(record.userAgent);
      return loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{browser}</span>
      );
    },
  },
  {
    title: "操作系统",
    dataIndex: "os",
    render: (_: string, record: VisitorsData) => {
      const { os } = parseUA(record.userAgent);
      return loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{os}</span>
      );
    },
  },
  {
    title: "访问时间",
    dataIndex: "createTime",
    width: 180,
    render: (val: string) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{dayjs(val).format("YYYY-MM-DD HH:mm:ss")}</span>
      ),
  },
  {
    title: "最近访问页面",
    dataIndex: "url",
    render: (val: string, record: VisitorsData) =>
      loading ? (
        <Skeleton.Input size="small" active />
      ) : (
        <span title={val}>
          {record.title && !/^文章详情/.test(record.title) ? record.title : val}
        </span>
      ),
  },
  {
    title: "外部来源",
    dataIndex: "referrer",
    render: (val: string | null) =>
      loading ? (
        <Skeleton.Input size="small" active />
      ) : (
        <span>{val || "直接访问 / 未知"}</span>
      ),
  },
  {
    title: "访问次数",
    dataIndex: "count",
    render: (val: number) =>
      loading ? <Skeleton.Input size="small" active /> : <span>{val}</span>,
  },
];

const hourlyXData = Array.from({ length: 24 }, (_, i) => `${i}时`);

const DEFAULT_TREND: TrafficData["trend"] = {
  dateList: [] as string[],
  pvData: { name: "访问次数", data: [] as number[] },
  uvData: { name: "访问会话数", data: [] as number[] },
};

const Traffic = () => {
  const { dateRange: searchDateRange } = useDateFilterSessionStorage();
  const scope = useMonitorFilters((state) => state.scope);
  const [result, setResult] = useState<{
    key: string;
    data: TrafficData;
  } | null>(null);
  const [visitorVisits, setVisitorVisits] = useState<
    Record<string, VisitorVisit[]>
  >({});
  const [visitorErrors, setVisitorErrors] = useState<Record<string, string>>(
    {},
  );
  const { startDate, endDate } = toDateParams(searchDateRange);
  const dataKey = `${scope}:${startDate}:${endDate}`;
  const trafficData = result?.key === dataKey ? result.data : null;
  const visitorKey = (sessionId: string) =>
    `${scope}:${startDate}:${endDate}:${sessionId}`;
  const isSingleDay = useMemo(
    () =>
      dayjs(searchDateRange[0]).format("YYYY-MM-DD") ===
      dayjs(searchDateRange[1]).format("YYYY-MM-DD"),
    [searchDateRange],
  );
  const granularity = isSingleDay ? "hour" : "day";
  useEffect(() => {
    let cancelled = false;
    getTraffic({
      startDate,
      endDate,
      granularity,
      scope,
    })
      .then((res) => {
        if (!cancelled) setResult({ key: dataKey, data: res.data });
      })
      .catch((error) => console.error("Failed to fetch traffic data:", error));
    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, granularity, scope, dataKey]);
  const trend = trafficData?.trend ?? DEFAULT_TREND;
  return (
    <div className={styles.page}>
      <div className={styles.chartContainer}>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>访问趋势</span>
            {isSingleDay && <span className={styles.desc}>按小时统计</span>}
          </div>
          <LineChart
            xData={trend.dateList}
            series={[trend.pvData, trend.uvData]}
          />
        </div>
      </div>
      <div className={styles.chartContainer}>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>访客访问记录</span>
            <span className={styles.desc}>
              IP 归属地仅供参考；展开可查看访问轨迹
            </span>
          </div>
          <Table
            rowKey="sessionId"
            dataSource={
              trafficData === null ? SKELETON_ROWS : trafficData.visitors
            }
            columns={visitorsColumns(trafficData === null)}
            pagination={{ pageSize: 10 }}
            size="small"
            scroll={{ x: "max-content" }}
            expandable={{
              expandedRowRender: (record) =>
                visitorErrors[visitorKey(record.sessionId)] ? (
                  <Alert
                    type="error"
                    title={visitorErrors[visitorKey(record.sessionId)]}
                  />
                ) : (
                  <Table
                    rowKey="id"
                    size="small"
                    pagination={false}
                    loading={!visitorVisits[visitorKey(record.sessionId)]}
                    dataSource={
                      visitorVisits[visitorKey(record.sessionId)] ?? []
                    }
                    columns={[
                      {
                        title: "页面",
                        dataIndex: "url",
                        render: (value: string, visit: VisitorVisit) =>
                          visit.title && !/^文章详情/.test(visit.title)
                            ? visit.title
                            : value,
                      },
                      {
                        title: "时间",
                        dataIndex: "createTime",
                        render: (value: string) =>
                          dayjs(value).format("YYYY-MM-DD HH:mm:ss"),
                      },
                    ]}
                  />
                ),
              onExpand: (expanded, record) => {
                if (!expanded || visitorVisits[visitorKey(record.sessionId)])
                  return;
                const key = visitorKey(record.sessionId);
                getVisitor(record.sessionId, { startDate, endDate, scope })
                  .then((res) =>
                    setVisitorVisits((current) => ({
                      ...current,
                      [key]: res.data,
                    })),
                  )
                  .catch(() =>
                    setVisitorErrors((current) => ({
                      ...current,
                      [key]: "访问轨迹加载失败，请稍后重试",
                    })),
                  );
              },
            }}
          />
        </div>
      </div>
      <div className={styles.chartContainer}>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>热门页面 Top 10</span>
          </div>
          <Table
            rowKey="url"
            dataSource={
              trafficData === null ? SKELETON_ROWS : trafficData.topPages
            }
            columns={buildTopPagesColumns(trafficData === null)}
            pagination={false}
            size="small"
            scroll={{ x: "max-content" }}
          />
        </div>
        {!isSingleDay && (
          <div className={styles.chartCard}>
            <div className={styles.chartTitle}>
              <span className={styles.title}>访问时段分布</span>
              <span className={styles.desc}>按小时统计访问次数</span>
            </div>
            <BarChart
              xData={hourlyXData}
              data={trafficData?.hourlyDistribution || []}
              name="访问次数"
              color="#2563eb"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default Traffic;
