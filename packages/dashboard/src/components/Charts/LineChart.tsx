import EChartsWrapper from "./EChartsWrapper";
import React, { type CSSProperties } from "react";
import type { EChartsOption } from "echarts";

const defaultColors = [
  "#2563eb",
  "#0d9488",
  "#d97706",
  "#dc2626",
  "#0284c7",
  "#7c3aed",
];

interface Series {
  name: string;
  data: (number | null)[];
  color?: string;
}

interface LineChartProps {
  xData: string[];
  series: Series[];
  style?: CSSProperties;
  loading?: boolean;
  showZero?: boolean;
}

const isEmpty = (xData: string[], series: Series[], showZero: boolean) => {
  if (xData.length === 0) return true;
  return series.every(
    (s) => s.data.length === 0 || s.data.every((v) => v === null || (!showZero && v === 0)),
  );
};

const emptyGraphic = {
  type: "group",
  left: "center",
  top: "center",
  children: [
    {
      type: "text",
      style: {
        text: "暂无数据",
        fill: "#94a3b8",
        fontSize: 14,
        fontWeight: 400,
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
      },
    },
  ],
};

const LineChart: React.FC<LineChartProps> = ({
  xData,
  series,
  style,
  loading,
  showZero = false,
}) => {
  if (isEmpty(xData, series, showZero)) {
    const option: EChartsOption = {
      graphic: emptyGraphic as any,
    };
    return <EChartsWrapper option={option} style={style} loading={loading} />;
  }

  const option: EChartsOption = {
    tooltip: {
      trigger: "axis",
      borderWidth: 1,
      borderColor: "#e2e8f0",
      borderRadius: 8,
      backgroundColor: "#ffffff",
      textStyle: {
        color: "#0f172a",
      },
      extraCssText: "box-shadow: 0 4px 16px rgba(15,23,42,0.08);",
    },
    legend: {
      data: series.map((s) => s.name),
      right: "4%",
      top: "0%",
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: {
        color: "#64748b",
        fontSize: 12,
      },
    },
    grid: {
      left: "3%",
      right: "6%",
      top: "14%",
      bottom: "3%",
      containLabel: true,
    },
    xAxis: {
      type: "category",
      data: xData,
      boundaryGap: false,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: "#94a3b8",
        interval:
          xData.length <= 14
            ? 0
            : xData.length <= 30
              ? 1
              : Math.floor(xData.length / 12),
        rotate: xData.length > 30 ? 30 : 0,
      },
    },
    yAxis: {
      type: "value",
      min: 0,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: {
        lineStyle: {
          type: "dashed",
          color: "#edf1f5",
        },
      },
      axisLabel: {
        color: "#94a3b8",
      },
    },
    animationDuration: 450,
    animationEasing: "cubicInOut",
    series: series.map((s, index) => {
      const color = s.color || defaultColors[index % defaultColors.length];
      return {
        name: s.name,
        type: "line" as const,
        smooth: 0.25,
        showSymbol: false,
        symbolSize: 8,
        data: s.data,
        lineStyle: {
          width: 2,
          color,
        },
        itemStyle: {
          color,
        },
        areaStyle: series.length === 1 ? { color: `${color}0d` } : undefined,
      };
    }),
  };

  return <EChartsWrapper option={option} style={style} loading={loading} />;
};

export default LineChart;
