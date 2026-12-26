import { Flex, Layout, theme, Modal } from "antd";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import Sidebar from "@/components/Layout/Sidebar";
import Header from "@/components/Layout/Header";
import MonitorFilters from "@/components/MonitorFilters";
import useUserStore from "@/store/userStore";
import styles from "./index.module.scss";

const { Content } = Layout;
const { confirm } = Modal;

const PAGE_META: Record<string, { title: string; description: string }> = {
  "/overview": { title: "概览", description: "查看博客访问情况、近期错误和网站状态。" },
  "/traffic": { title: "流量分析", description: "查看访客来源、IP 归属地和访问轨迹。" },
  "/errors": { title: "错误追踪", description: "聚合查看前后台异常，快速定位重复问题。" },
  "/uptime": { title: "网站可用性", description: "查看检测结果、故障记录和证书到期时间。" },
};

export default function MainLayout() {
  const { token } = theme.useToken();
  const { isLoginExpired, setLoginExpired } = useUserStore();
  const navigate = useNavigate();
  const location = useLocation();
  const showFilters = ["/overview", "/traffic", "/errors", "/uptime"].includes(location.pathname);
  const page = PAGE_META[location.pathname];

  if (isLoginExpired) {
    confirm({
      title: "提示",
      content: "登录状态已过期，您可以停留在该页面或者重新登录",
      okText: "重新登录",
      cancelText: "取消",
      centered: true,
      onOk() {
        navigate("/login");
      },
      onCancel() {
        setLoginExpired(false);
      },
    });
  }

  return (
    <Layout className={styles.layout}>
      <Sidebar />
      <Flex
        vertical
        style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: "hidden" }}
      >
        <Header />
        <Content
          className={styles.content}
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "auto",
            backgroundColor: token.colorBgLayout,
          }}
        >
          <div className={styles.contentInner}>
            {page && <div className={styles.pageHeading}>
              <h1>{page.title}</h1>
              <p>{page.description}</p>
            </div>}
            {showFilters && <MonitorFilters scopeVisible={location.pathname !== "/uptime"} />}
            <Outlet />
          </div>
        </Content>
      </Flex>
    </Layout>
  );
}
