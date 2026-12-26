import { Segmented, Space } from "antd";
import DateSelect from "@/components/DateSelect";
import {
  useMonitorFilters,
  type MonitorScope,
} from "@/store/monitorFiltersStore";

export default function MonitorFilters({
  scopeVisible = true,
}: {
  scopeVisible?: boolean;
}) {
  const { scope, setScope, preset, dateRange, setDate } = useMonitorFilters();
  return (
    <Space
      wrap
      size={12}
      style={{
        marginBottom: 24,
        width: "100%",
        justifyContent: "space-between",
      }}
    >
      {scopeVisible && (
        <Segmented<MonitorScope>
          size="middle"
          value={scope}
          onChange={setScope}
          options={[
            { label: "前台", value: "front" },
            { label: "后台", value: "admin" },
            { label: "全部", value: "all" },
          ]}
        />
      )}
      <DateSelect value={dateRange} preset={preset} onChange={setDate} />
    </Space>
  );
}
