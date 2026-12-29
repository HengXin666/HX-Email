import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hx/ui/ui/select";
import type React from "react";

const ALL = "__all__";

interface FilterSelectProps {
  label: string;
  value: string;
  allLabel: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  icon?: React.ReactNode;
}

/** 列表筛选下拉: 空串表示全部, label 作读屏名 */
export const FilterSelect: React.FC<FilterSelectProps> = ({
  label,
  value,
  allLabel,
  options,
  onChange,
  icon,
}) => (
  <Select value={value || ALL} onValueChange={(next) => onChange(next === ALL ? "" : next)}>
    <SelectTrigger aria-label={label} className="w-full sm:w-44">
      {icon}
      <SelectValue />
    </SelectTrigger>
    <SelectContent position="popper">
      <SelectItem value={ALL}>{allLabel}</SelectItem>
      {options.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
