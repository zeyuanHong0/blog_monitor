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

interface PieChartProps {
  data: { name: string; value: number }[];
  title?: string;
  style?: CSSProperties;
  loading?: boolean;
}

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

const PieChart: React.FC<PieChartProps> = ({ data, title, style, loading }) => {
  if (!data || data.length === 0) {
    const option: EChartsOption = {
      title: title
        ? {
            text: title,
            left: "center",
            textStyle: { fontSize: 14, fontWeight: 500, color: "#0f172a" },
          }
        : undefined,
      graphic: emptyGraphic as any,
    };
    return <EChartsWrapper option={option} style={style} loading={loading} />;
  }

  const option: EChartsOption = {
    title: title
      ? {
          text: title,
          left: "center",
          textStyle: {
            fontSize: 14,
            fontWeight: 500,
            color: "#0f172a",
          },
        }
      : undefined,
    tooltip: {
      trigger: "item",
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
      orient: "horizontal",
      bottom: "0%",
      left: "center",
      icon: "circle",
      itemWidth: 8,
      itemHeight: 8,
      textStyle: {
        color: "#64748b",
        fontSize: 12,
      },
    },
    color: defaultColors,
    animationDuration: 450,
    animationEasing: "cubicInOut",
    series: [
      {
        type: "pie",
        radius: ["40%", "70%"],
        center: ["50%", "45%"],
        padAngle: 1,
        data: data || [],
        itemStyle: {
          borderRadius: 4,
        },
        label: {
          show: true,
          formatter: "{b}: {d}%",
          fontSize: 12,
          color: "#64748b",
        },
        emphasis: {
          scaleSize: 3,
          itemStyle: {
            shadowBlur: 0,
          },
          label: {
            show: true,
            fontSize: 14,
            fontWeight: "bold",
          },
        },
      },
    ],
  };

  return <EChartsWrapper option={option} style={style} loading={loading} />;
};

export default PieChart;
