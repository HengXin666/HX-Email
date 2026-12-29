import { Field } from "@hx/ui/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@hx/ui/ui/select";
import type React from "react";

// Radix 不收空串, 用哨兵替换
const EMPTY_VALUE = "__hx_empty__";

interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

interface OptionSelectProps {
  label?: string;
  value: string | number;
  onChange: (value: string) => void;
  options: SelectOption[];
  id?: string;
  disabled?: boolean;
  className?: string;
  selectClassName?: string;
  placeholder?: string;
  icon?: React.ReactNode;
}

const toItem = (value: string | number): string => String(value) || EMPTY_VALUE;

/**
 * 选项数组 + 空串值的薄适配, 不在这里加样式或新能力
 * .agents/notes/implemented/architecture/2026-12-29-web-hx-ui-foundation.md
 */
export const OptionSelect: React.FC<OptionSelectProps> = ({
  label,
  value,
  onChange,
  options,
  id,
  disabled = false,
  className,
  selectClassName,
  placeholder,
  icon,
}) => (
  <Field label={label} htmlFor={id} className={className}>
    <Select
      value={toItem(value)}
      disabled={disabled}
      onValueChange={(next) => onChange(next === EMPTY_VALUE ? "" : next)}
    >
      <SelectTrigger
        id={id}
        className={`w-full min-w-0 *:data-[slot=select-value]:min-w-0 ${selectClassName ?? ""}`}
      >
        {icon}
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper">
        {options.map((option) => (
          <SelectItem key={option.value} value={toItem(option.value)} disabled={option.disabled}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </Field>
);
