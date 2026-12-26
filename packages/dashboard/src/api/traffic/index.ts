import request from "@/utils/axios";
import type { TrafficResponse, TrafficSearchParams, VisitorVisit } from "./types";
import type { BaseResponse } from "./types";

enum API {
  DASHBOARD_TRAFFIC = "/dashboard/traffic",
}

export const getTraffic = (
  data: TrafficSearchParams,
): Promise<TrafficResponse> => {
  const { startDate, endDate, granularity, scope } = data;
  return request.get(API.DASHBOARD_TRAFFIC, {
    params: {
      startDate,
      endDate,
      scope,
      ...(granularity ? { granularity } : {}),
    },
  });
};

export const getVisitor = (sessionId: string, params: { startDate: string; endDate: string; scope: TrafficSearchParams["scope"] }): Promise<BaseResponse & { data: VisitorVisit[] }> =>
  request.get(`${API.DASHBOARD_TRAFFIC.replace('/traffic', '/visitors')}/${encodeURIComponent(sessionId)}`, { params });
