import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { DATE_RANGE_PRESETS, type Preset } from "@/constants";
import { getDefaultRange } from "@/utils/dateRange";

export type MonitorScope = "front" | "admin" | "all";

type MonitorFilters = {
  scope: MonitorScope;
  preset: Preset;
  dateRange: [string, string];
  setScope: (scope: MonitorScope) => void;
  setDate: (dateRange: [string, string], preset: Preset) => void;
};

export const useMonitorFilters = create<MonitorFilters>()(
  persist(
    (set) => ({
      scope: "front",
      preset: "7d",
      dateRange: getDefaultRange("7d"),
      setScope: (scope) => set({ scope }),
      setDate: (dateRange, preset) => set({ dateRange, preset }),
    }),
    {
      name: "blog-monitor-filters",
      storage: createJSONStorage(() => sessionStorage),
      partialize: ({ scope, preset, dateRange }) => ({
        scope,
        preset,
        dateRange,
      }),
      merge: (persisted, current) => {
        const saved = persisted as Partial<MonitorFilters> | undefined;
        if (
          !saved?.preset ||
          !DATE_RANGE_PRESETS.some((item) => item.value === saved.preset) ||
          !Array.isArray(saved.dateRange) ||
          saved.dateRange.length !== 2
        )
          return current;
        const scope =
          saved.scope && ["front", "admin", "all"].includes(saved.scope)
            ? saved.scope
            : current.scope;
        return {
          ...current,
          preset: saved.preset,
          scope,
          dateRange:
            saved.preset === "custom"
              ? saved.dateRange
              : getDefaultRange(saved.preset),
        };
      },
    },
  ),
);
