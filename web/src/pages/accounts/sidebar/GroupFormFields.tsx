import { Checkbox } from "@hx/ui/ui/checkbox";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import type React from "react";
import { GROUP_COLORS, PROVIDER_CHANNEL_OPTIONS } from "../constants";

export interface GroupFormValue {
  name: string;
  color: string;
  proxy: string;
  provider: string;
  polling: boolean;
  notify: boolean;
}

interface GroupFormFieldsProps {
  value: GroupFormValue;
  onChange: (patch: Partial<GroupFormValue>) => void;
  onPollingChange?: (value: boolean) => void;
  onNotifyChange?: (value: boolean) => void;
  namePlaceholder?: string;
  /** 代理地址右侧 (测试按钮) 与下方结果 */
  proxyAction?: React.ReactNode;
  proxyHint?: React.ReactNode;
}

export function GroupFormFields({
  value,
  onChange,
  onPollingChange,
  onNotifyChange,
  namePlaceholder,
  proxyAction,
  proxyHint,
}: GroupFormFieldsProps): React.JSX.Element {
  return (
    <div className="space-y-4">
      <Field label="分组名称">
        <Input
          value={value.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder={namePlaceholder}
        />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">颜色</legend>
        <div className="flex flex-wrap gap-2">
          {GROUP_COLORS.map((color: string) => (
            <button
              type="button"
              key={color}
              aria-label={`颜色 ${color}`}
              aria-pressed={value.color === color}
              onClick={() => onChange({ color })}
              className="size-7 rounded-full transition-transform duration-150 aria-pressed:scale-110 aria-pressed:ring-2 aria-pressed:ring-foreground aria-pressed:ring-offset-2 aria-pressed:ring-offset-background focus-visible:outline-2 focus-visible:outline-ring"
              style={{ background: color }}
            />
          ))}
        </div>
      </fieldset>
      <Field label="代理地址（可选）" description={proxyHint}>
        <div className="flex gap-2">
          <Input
            className="flex-1"
            value={value.proxy}
            onChange={(e) => onChange({ proxy: e.target.value })}
            placeholder="例如: 127.0.0.1:7890 或 http://host:port"
          />
          {proxyAction}
        </div>
      </Field>
      <Field label="限定渠道（可选）">
        <OptionSelect
          value={value.provider}
          onValueChange={(provider) => onChange({ provider })}
          options={PROVIDER_CHANNEL_OPTIONS}
        />
      </Field>
      <div className="space-y-3">
        <Field orientation="horizontal" label="自动轮询组内邮箱">
          <Checkbox
            checked={value.polling}
            onCheckedChange={(state) =>
              onPollingChange
                ? onPollingChange(state === true)
                : onChange({ polling: state === true })
            }
          />
        </Field>
        <Field orientation="horizontal" label="发送新邮件通知与转发">
          <Checkbox
            checked={value.notify}
            onCheckedChange={(state) =>
              onNotifyChange ? onNotifyChange(state === true) : onChange({ notify: state === true })
            }
          />
        </Field>
      </div>
    </div>
  );
}
