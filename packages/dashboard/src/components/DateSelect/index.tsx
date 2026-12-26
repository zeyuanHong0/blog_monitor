import { Button, DatePicker, Space } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { DATE_RANGE_PRESETS, type Preset } from "@/constants";
import { resolveRange } from "@/utils/dateRange";

const { RangePicker } = DatePicker;

interface DateSelectProps {
  onChange: (value: [string, string], preset: Preset) => void;
  defaultPreset?: Preset;
  preset?: Preset;
  value?: [string, string];
}

export default function DateSelect({
  onChange,
  defaultPreset = "7d",
  preset = defaultPreset,
  value,
}: DateSelectProps) {
  const changePreset = (next: Preset) => {
    if (next === "custom") return;
    const [start, end] = resolveRange(next);
    onChange([start.toISOString(), end.toISOString()], next);
  };
  const changeRange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (dates?.[0] && dates[1]) {
      onChange(
        [
          dates[0].startOf("day").toISOString(),
          dates[1].endOf("day").toISOString(),
        ],
        "custom",
      );
    }
  };
  return (
    <Space wrap size={6}>
      {DATE_RANGE_PRESETS.filter((item) => item.value !== "custom").map(
        (item) => (
          <Button
            key={item.value}
            size="middle"
            type={preset === item.value ? "primary" : "default"}
            onClick={() => changePreset(item.value)}
          >
            {item.label}
          </Button>
        ),
      )}
      <RangePicker
        size="middle"
        allowClear={false}
        placeholder={["开始日期", "结束日期"]}
        value={value ? [dayjs(value[0]), dayjs(value[1])] : null}
        disabledDate={(date) => date.isAfter(dayjs(), "day")}
        onChange={changeRange}
        style={{ width: 235 }}
      />
    </Space>
  );
}
