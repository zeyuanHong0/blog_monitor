import { type MonitorConfig, type MonitorContext } from "./types";
import { Reporter } from "./reporter";
import { PageViewCollector } from "./collectors/pageview";
import { PerformanceCollector } from "./collectors/performance";
import { SoftNavigationCollector } from "./collectors/soft-navigation";
import { ErrorCollector } from "./collectors/error";
import { EventCollector } from "./collectors/event";
import { getMonitorSessionId } from "./utils";

interface Collector {
  start(): void;
  stop(): void;
}

class BlogMonitorCore {
  private config!: MonitorConfig;
  private reporter!: Reporter;
  private collectors: Collector[] = [];
  private ctx!: MonitorContext;
  private initialized = false;
  private errorCollector: ErrorCollector | null = null;
  private eventCollector: EventCollector | null = null;
  private pageViewCollector: PageViewCollector | null = null;

  // 初始化
  init(config: MonitorConfig): void {
    if (this.initialized) return;

    this.config = {
      enablePerformance: false,
      enableError: true,
      enableSoftNavigation: false,
      expectedStatusCodes: [401, 403, 404],
      sampleRate: 1.0,
      maxBatchSize: 10,
      flushInterval: 5000,
      maxRetries: 3,
      ...config,
    };

    this.reporter = new Reporter(this.config);

    this.ctx = {
      config: this.config,
      reporter: this.reporter,
      sessionId: getMonitorSessionId(),
    };

    const pvCollector = new PageViewCollector(this.ctx);
    this.pageViewCollector = pvCollector;
    this.collectors.push(pvCollector);

    if (this.config.enablePerformance) {
      const performanceCollector = new PerformanceCollector(this.ctx);
      this.collectors.push(performanceCollector);
    }

    if (this.config.enableSoftNavigation) {
      const softNavCollector = new SoftNavigationCollector(this.ctx);
      this.collectors.push(softNavCollector);
    }

    if (this.config.enableError) {
      this.errorCollector = new ErrorCollector(this.ctx);
      this.collectors.push(this.errorCollector);
    }

    this.eventCollector = new EventCollector(this.ctx);

    this.collectors.forEach((collector) => collector.start());

    this.initialized = true;
  }

  // 手动上报
  track(eventName: string, data?: Record<string, any>): void {
    if (!this.initialized) {
      console.warn("BlogMonitor 尚未初始化");
      return;
    }
    if (this.eventCollector) {
      this.eventCollector.track(eventName, data);
    }
  }

  setPageTitle(title: string): void {
    this.pageViewCollector?.setPageTitle(title);
  }

  /**
   * 手动上报自定义错误
   */
  reportError(error: Error | string, metadata?: Record<string, any>): void {
    if (!this.initialized) {
      console.warn("BlogMonitor 尚未初始化");
      return;
    }
    if (this.errorCollector) {
      this.errorCollector.reportError(error, metadata);
    }
  }

  async destroy(): Promise<void> {
    if (!this.initialized) return;
    this.collectors.forEach((c) => c.stop());
    this.collectors = [];
    await this.reporter.destroy();
    this.initialized = false;
  }
}

export const BlogMonitor = new BlogMonitorCore();
