import request from "@/utils/axios";
import type { OverviewResponse } from "./types";
import type { MonitorScope } from "@/store/monitorFiltersStore";

enum API {
  DASHBOARD_OVERVIEW = "/dashboard/overview",
}

export const getOverview = (params: { startDate: string; endDate: string; scope: MonitorScope }): Promise<OverviewResponse> => {
  return request.get(API.DASHBOARD_OVERVIEW, { params });
};
