import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { BarChart3, UserRound, Bug, ShieldCheck } from "lucide-react";
import { Skeleton, Table, Tag } from "antd";

import { getOverview } from "@/api/overview";
import type { OverviewData } from "@/api/overview/types";

import styles from "./index.module.scss";
import StatCard from "@/components/StatCard";
import { LineChart, PieChart } from "@/components/Charts";
import { useMonitorFilters } from "@/store/monitorFiltersStore";
import { toDateParams } from "@/utils/dateRange";

const SKELETON_ROWS: any[] = Array.from({ length: 5 }, (_, i) => ({
  id: i,
  url: `__skeleton__${i}`,
}));

const buildTopPagesColumns = (loading: boolean) => [
  {
    title: "排名",
    key: "rank",
    width: 60,
    render: (_: any, __: any, index: number) =>
      loading ? (
        <Skeleton.Input size="small" active />
      ) : (
        <span>{index + 1}</span>
      ),
  },
  {
    title: "页面",
    dataIndex: "url",
    render: (val: string, record: { title?: string }) =>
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

const errorTypeConfig: Record<string, { color: string; label: string }> = {
  js: { color: "red", label: "脚本错误" },
  promise: { color: "orange", label: "异步错误" },
  resource: { color: "green", label: "资源加载失败" },
  ajax: { color: "blue", label: "接口错误" },
  network: { color: "purple", label: "网络" },
  framework: { color: "cyan", label: "框架" },
  custom: { color: "geekblue", label: "自定义" },
  unknown: { color: "default", label: "未知" },
};

const buildLatestErrorsColumns = (loading: boolean) => [
  {
    title: "类型",
    dataIndex: "errorType",
    width: 100,
    render: (type: string) => {
      if (loading) {
        return <Skeleton.Input size="small" active />;
      }
      const cfg = errorTypeConfig[type];
      return <Tag color={cfg?.color}>{cfg?.label ?? type}</Tag>;
    },
  },
  {
    title: "错误信息",
    dataIndex: "message",
    render: (val: string) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{val}</span>
      ),
  },
  {
    title: "页面",
    dataIndex: "url",
    ellipsis: true,
    width: 150,
    render: (val: string) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{val}</span>
      ),
  },
  {
    title: "时间",
    dataIndex: "createTime",
    width: 200,
    render: (val: string) =>
      loading ? (
        <Skeleton.Input size="small" active />
      ) : (
        <span>{new Date(val).toLocaleString()}</span>
      ),
  },
];

const DEFAULT_TREND: OverviewData["trend"] = {
  dateList: [] as string[],
  pvData: { name: "访问次数", data: [] as number[] },
  uvData: { name: "访问会话数", data: [] as number[] },
  errorCountData: { name: "错误数", data: [] as number[] },
};

const Overview = () => {
  const navigate = useNavigate();
  const [result, setResult] = useState<{
    key: string;
    data: OverviewData;
  } | null>(null);
  const scope = useMonitorFilters((state) => state.scope);
  const dateRange = useMonitorFilters((state) => state.dateRange);
  const { startDate, endDate } = toDateParams(dateRange);
  const key = `${scope}:${startDate}:${endDate}`;
  const overviewData = result?.key === key ? result.data : null;

  useEffect(() => {
    let cancelled = false;
    getOverview({ startDate, endDate, scope })
      .then((res) => {
        if (!cancelled) setResult({ key, data: res.data });
      })
      .catch((error) => console.error("Failed to fetch overview data:", error));
    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, scope, key]);

  const today = overviewData?.today;
  const trend = overviewData?.trend ?? DEFAULT_TREND;

  const cardList = [
    {
      title: "访问次数",
      value: today?.pv ?? "-",
      icon: <BarChart3 size={20} />,
    },
    {
      title: "访问会话数",
      value: today?.uv ?? "-",
      icon: <UserRound size={20} />,
    },
    {
      title: "错误次数",
      value: today?.errorCount ?? "-",
      icon: <Bug size={20} />,
    },
    {
      title: "近 24小时可用率",
      value: overviewData
        ? overviewData.uptime === null
          ? "暂无检测"
          : `${overviewData.uptime}%`
        : "-",
      icon: <ShieldCheck size={20} />,
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.cardContainer}>
        {cardList.map((item) => (
          <StatCard
            key={item.title}
            title={item.title}
            value={item.value}
            icon={item.icon}
          />
        ))}
      </div>
      <div className={styles.chartContainer}>
        <div className={`${styles.chartCard} ${styles.fullWidth}`}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>访问趋势</span>
            <span className={styles.desc}>访问次数 / 访问会话数</span>
          </div>
          <LineChart
            xData={trend.dateList}
            series={[trend.pvData, trend.uvData]}
          />
        </div>

        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>错误趋势</span>
          </div>
          <LineChart
            xData={trend.dateList}
            series={[{ ...trend.errorCountData, color: "#dc2626" }]}
            showZero
          />
        </div>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>浏览器分布</span>
          </div>
          <PieChart data={today?.browserDistribution ?? []} />
        </div>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>设备类型分布</span>
          </div>
          <PieChart data={today?.deviceDistribution ?? []} />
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
              overviewData === null
                ? SKELETON_ROWS
                : overviewData?.today?.topPages
            }
            columns={buildTopPagesColumns(overviewData === null)}
            pagination={false}
            size="small"
            scroll={{ x: "max-content" }}
          />
        </div>

        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>最新错误列表</span>
          </div>
          <Table
            rowKey="id"
            dataSource={
              overviewData === null ? SKELETON_ROWS : overviewData?.latestErrors
            }
            columns={buildLatestErrorsColumns(overviewData === null)}
            pagination={false}
            size="small"
            scroll={{ x: "max-content" }}
            onRow={(record) => ({
              onClick: () => record.id && navigate(`/errors/${record.id}`),
              style: { cursor: "pointer" },
            })}
          />
        </div>
      </div>
    </div>
  );
};

export default Overview;
