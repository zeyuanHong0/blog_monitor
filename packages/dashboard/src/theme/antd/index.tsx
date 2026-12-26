import { StyleProvider } from "@ant-design/cssinjs";
import { ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import "antd/dist/reset.css";

type Props = {
  children: React.ReactNode;
};
export default function AntdConfig({ children }: Props) {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: "#2563eb",
          colorInfo: "#2563eb",
          colorSuccess: "#16a34a",
          colorWarning: "#d97706",
          colorError: "#dc2626",
          colorText: "#0f172a",
          colorTextSecondary: "#64748b",
          colorTextTertiary: "#94a3b8",
          colorBorder: "#e2e8f0",
          colorBorderSecondary: "#edf1f5",
          colorBgLayout: "#f8fafc",
          colorBgContainer: "#ffffff",
          borderRadius: 8,
          controlHeight: 36,
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        },
        components: {
          Menu: {
            itemSelectedBg: "#eff6ff",
            itemSelectedColor: "#1d4ed8",
            subMenuItemSelectedColor: "#1d4ed8",
            itemHoverBg: "#f1f5f9",
            itemHoverColor: "#0f172a",
            itemActiveBg: "#e2e8f0",
            itemBorderRadius: 8,
            itemMarginInline: 8,
          },
          Button: {
            defaultBorderColor: "#e2e8f0",
            defaultHoverBorderColor: "#cbd5e1",
            defaultHoverColor: "#0f172a",
          },
          Table: {
            headerBg: "#f8fafc",
            headerColor: "#475569",
            rowHoverBg: "#f8fafc",
            borderColor: "#edf1f5",
            headerBorderRadius: 8,
          },
          Segmented: {
            trackBg: "#edf1f5",
            itemSelectedBg: "#ffffff",
            itemSelectedColor: "#0f172a",
          },
        },
      }}
    >
      {/* https://ant.design/docs/react/compatible-style-cn#styleprovider */}
      <StyleProvider hashPriority="high">{children}</StyleProvider>
    </ConfigProvider>
  );
}
