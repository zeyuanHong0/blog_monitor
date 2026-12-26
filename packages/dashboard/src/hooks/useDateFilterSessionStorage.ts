import type { Preset } from "@/constants";
import { useMonitorFilters } from "@/store/monitorFiltersStore";

export const useDateFilterSessionStorage = (options?: {
  storageKey?: string;
  defaultPreset?: Exclude<Preset, "custom">;
}) => {
  void options;
  const preset = useMonitorFilters((state) => state.preset);
  const dateRange = useMonitorFilters((state) => state.dateRange);
  const onDateChange = useMonitorFilters((state) => state.setDate);
  return { preset, dateRange, onDateChange };
};
