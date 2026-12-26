import type { MonitorContext } from "../types";
import { ReportType } from "../types";
import {
  createBasedata,
  generateVisitId,
  getPageInfo,
  refreshMonitorSession,
} from "../utils";

export class PageViewCollector {
  private ctx: MonitorContext;
  private referrerUrl: string = document.referrer || ""; // 上一次访问的url
  private lastReportedUrl: string = ""; // 上一次上报的url
  private originalPushState!: typeof history.pushState;
  private originalReplaceState!: typeof history.replaceState;
  private readonly handlePopState = () => this.reportPageView();
  private isStarted: boolean = false;
  private currentId = "";
  private currentTitle = "";
  private titleObserver: MutationObserver | null = null;
  private titleTimer: number | null = null;

  constructor(ctx: MonitorContext) {
    this.ctx = ctx;
  }

  start() {
    if (this.isStarted) return;
    this.isStarted = true;

    this.reportPageView(); // 上报初始页面访问
    if (typeof MutationObserver !== "undefined" && document.head) {
      this.titleObserver = new MutationObserver(() => {
        if (this.titleTimer !== null) return;
        this.titleTimer = window.setTimeout(() => {
          this.titleTimer = null;
          this.setPageTitle(document.title);
        }, 150);
      });
      this.titleObserver.observe(document.head, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    }

    // 重写 history.pushState和history.replaceState来监听SPA路由变化
    this.originalPushState = history.pushState;
    history.pushState = (...args) => {
      this.originalPushState.apply(history, args);
      this.reportPageView();
    };

    this.originalReplaceState = history.replaceState;
    history.replaceState = (...args) => {
      this.originalReplaceState.apply(history, args);
      this.reportPageView();
    };

    window.addEventListener("popstate", this.handlePopState);
  }

  stop() {
    if (!this.isStarted) return;
    this.isStarted = false;

    // 恢复原始的history方法
    history.pushState = this.originalPushState;
    history.replaceState = this.originalReplaceState;
    window.removeEventListener("popstate", this.handlePopState);
    this.titleObserver?.disconnect();
    if (this.titleTimer !== null) clearTimeout(this.titleTimer);
  }

  setPageTitle(title: string): void {
    if (
      !this.isStarted ||
      !title ||
      title === this.currentTitle ||
      !this.currentId
    )
      return;
    this.currentTitle = title;
    this.ctx.reporter.add({
      type: ReportType.PAGEVIEW,
      ...createBasedata(this.ctx),
      id: this.currentId,
      url: this.lastReportedUrl,
      referrer: this.referrerUrl,
      title,
      titleOnly: true,
    });
  }

  private reportPageView(): void {
    const { url, title } = getPageInfo();

    if (url === this.lastReportedUrl) return; // 避免重复上报同一个页面
    this.ctx.sessionId = refreshMonitorSession(this.ctx.sessionId);
    const previousUrl = this.lastReportedUrl;
    this.currentId = generateVisitId();
    this.currentTitle = title;

    this.ctx.reporter.add({
      type: ReportType.PAGEVIEW,
      ...createBasedata(this.ctx),
      id: this.currentId,
      url,
      referrer: this.referrerUrl,
      title,
    });

    // 派发路由变化事件，通知 SoftNavigationCollector
    window.dispatchEvent(
      new CustomEvent("__blog_monitor_route_change__", {
        detail: { newUrl: url, oldUrl: previousUrl },
      }),
    );

    this.referrerUrl = url;
    this.lastReportedUrl = url;
  }
}
