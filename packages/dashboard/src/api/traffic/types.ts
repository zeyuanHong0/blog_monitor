export interface BaseResponse {
  code: number;
  message: string;
}

export interface TopPage {
  url: string;
  count: number;
  title?: string;
}

export interface TrendSeries {
  name: string;
  data: number[];
}

export interface TrendData {
  dateList: string[];
  pvData: TrendSeries;
  uvData: TrendSeries;
}

// 访客数据
export interface VisitorsData {
  sessionId: string;
  ip: string | null;
  userAgent: string;
  createTime: string;
  firstSeen: string;
  url: string;
  title: string;
  referrer: string | null;
  count: number;
  country: string | null;
  province: string | null;
  city: string | null;
  isp: string | null;
}

export interface VisitorVisit {
  id: string;
  url: string;
  title: string;
  referrer: string | null;
  createTime: string;
}

export interface TrafficData {
  trend: TrendData;
  topPages: TopPage[];
  hourlyDistribution: number[];
  visitors: VisitorsData[];
}

export interface TrafficResponse extends BaseResponse {
  data: TrafficData;
}

export interface TrafficSearchParams {
  startDate: string;
  endDate: string;
  granularity?: "hour" | "day";
  scope: "front" | "admin" | "all";
}
