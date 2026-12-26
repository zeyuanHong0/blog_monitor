import { useEffect, useMemo, useState } from "react";
import { Select, Skeleton, Table, Tag } from "antd";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";

import { getErrors } from "@/api/errors";
import type { ErrorsData } from "@/api/errors/types";
import { useDateFilterSessionStorage } from "@/hooks/useDateFilterSessionStorage";
import { useMonitorFilters } from "@/store/monitorFiltersStore";
import { toDateParams } from "@/utils/dateRange";

import styles from "./index.module.scss";
import { LineChart } from "@/components/Charts";

const SKELETON_ROWS: any[] = Array.from({ length: 5 }, (_, index) => ({
  id: `__skeleton__${index}`,
  errorType: "",
  message: "",
  lastSeen: "",
}));

// 错误类型 Tag 颜色
const errorTypeMap: Record<string, { color: string; label: string }> = {
  js: { color: "red", label: "脚本错误" },
  promise: { color: "orange", label: "异步错误" },
  resource: { color: "green", label: "资源加载失败" },
  ajax: { color: "blue", label: "接口错误" },
  network: { color: "purple", label: "网络" },
  framework: { color: "cyan", label: "框架" },
  custom: { color: "geekblue", label: "自定义" },
  unknown: { color: "default", label: "未知" },
};

const buildColumns = (loading: boolean) => [
  {
    title: "类型",
    dataIndex: "errorType",
    width: 150,
    render: (type: string) => {
      if (loading) {
        return <Skeleton.Input size="small" active />;
      }
      const config = errorTypeMap[type] || { color: "default", label: type };
      return <Tag color={config.color}>{config.label}</Tag>;
    },
  },
  {
    title: "错误信息",
    dataIndex: "message",
    ellipsis: true,
    render: (value: string) =>
      loading ? (
        <Skeleton.Input size="small" active block />
      ) : (
        <span>{value}</span>
      ),
  },
  {
    title: "发生时间",
    dataIndex: "lastSeen",
    width: 200,
    render: (value: string) =>
      loading ? (
        <Skeleton.Input size="small" active />
      ) : (
        <span>{dayjs(value).format("YYYY-MM-DD HH:mm:ss")}</span>
      ),
  },
  {
    title: "发生次数",
    dataIndex: "count",
    render: (value: number) =>
      loading ? <Skeleton.Input size="small" active /> : value,
  },
  {
    title: "影响页面",
    dataIndex: "affectedPages",
    render: (value: number) =>
      loading ? <Skeleton.Input size="small" active /> : value,
  },
];

const DEFAULT_TREND: ErrorsData["trend"] = {
  dateList: [] as string[],
  errorCountData: { name: "错误总次数", data: [] as number[] },
  jsErrorCountData: { name: "JS错误数", data: [] as number[] },
  promiseErrorCountData: { name: "Promise错误数", data: [] as number[] },
  resourceErrorCountData: { name: "资源错误数", data: [] as number[] },
  ajaxErrorCountData: { name: "接口错误数", data: [] as number[] },
  networkErrorCountData: { name: "网络错误数", data: [] as number[] },
  otherErrorCountData: { name: "其他错误数", data: [] as number[] },
};

const Errors = () => {
  const navigate = useNavigate();
  const { dateRange: searchDateRange } = useDateFilterSessionStorage();
  const scope = useMonitorFilters((state) => state.scope);
  const [errorFilter, setErrorFilter] = useState("total");
  const { startDate, endDate } = toDateParams(searchDateRange);
  const key = `${scope}:${startDate}:${endDate}`;
  const [result, setResult] = useState<{
    key: string;
    data: ErrorsData;
  } | null>(null);
  const errors = result?.key === key ? result.data : null;
  const isSingleDay = useMemo(
    () =>
      dayjs(searchDateRange[0]).format("YYYY-MM-DD") ===
      dayjs(searchDateRange[1]).format("YYYY-MM-DD"),
    [searchDateRange],
  );
  const granularity = isSingleDay ? "hour" : "day";
  useEffect(() => {
    let cancelled = false;
    getErrors({
      startDate,
      endDate,
      granularity,
      scope,
    })
      .then((res) => {
        if (!cancelled) setResult({ key, data: res.data });
      })
      .catch((error) => console.error("Failed to fetch error data:", error));
    return () => {
      cancelled = true;
    };
  }, [startDate, endDate, granularity, scope, key]);
  const trend = errors?.trend ?? DEFAULT_TREND;
  const trendOptions = [
    { label: "全部错误", value: "total" },
    { label: "脚本错误", value: "js" },
    { label: "异步错误", value: "promise" },
    { label: "资源加载失败", value: "resource" },
    { label: "接口错误", value: "ajax" },
    { label: "网络错误", value: "network" },
    { label: "其他错误", value: "other" },
  ];
  const trendMap = {
    total: trend.errorCountData,
    js: trend.jsErrorCountData,
    promise: trend.promiseErrorCountData,
    resource: trend.resourceErrorCountData,
    ajax: trend.ajaxErrorCountData,
    network: trend.networkErrorCountData,
    other: trend.otherErrorCountData,
  };
  return (
    <div className={styles.page}>
      <div className={styles.chartContainer}>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>错误趋势</span>
            <Select
              size="small"
              value={errorFilter}
              options={trendOptions}
              onChange={setErrorFilter}
              style={{ width: 140 }}
            />
          </div>
          <LineChart
            xData={trend.dateList ?? []}
            series={[{ ...trendMap[errorFilter as keyof typeof trendMap], color: "#dc2626" }]}
            showZero
            style={{ height: 350 }}
          />
        </div>
      </div>
      <div className={styles.chartContainer}>
        <div className={styles.chartCard}>
          <div className={styles.chartTitle}>
            <span className={styles.title}>错误列表</span>
          </div>
          <Table
            rowKey="id"
            dataSource={
              errors === null
                ? SKELETON_ROWS
                : (errors?.list ?? []).filter(
                    (error) =>
                      errorFilter === "total" ||
                      (errorFilter === "js"
                        ? ["js", "framework"].includes(error.errorType)
                        : errorFilter === "other"
                          ? ["custom", "unknown"].includes(error.errorType)
                          : error.errorType === errorFilter),
                  )
            }
            columns={buildColumns(errors === null)}
            pagination={{ pageSize: 10 }}
            size="small"
            onRow={(record) => ({
              onClick: () => navigate(`/errors/${record.id}`),
              style: { cursor: "pointer" },
            })}
          />
        </div>
      </div>
    </div>
  );
};

export default Errors;
