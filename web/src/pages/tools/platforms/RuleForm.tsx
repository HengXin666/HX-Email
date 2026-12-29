import { Button } from "@hx/ui/ui/button";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import React, { useState } from "react";
import { toast } from "sonner";
import type { PlatformRuleInput } from "../../../types";
import { FIELD_OPTIONS, TYPE_OPTIONS } from "./recognitionModel";

interface RuleFormProps {
  initial: PlatformRuleInput;
  isEditing: boolean;
  onCancel: () => void;
  onSave: (payload: PlatformRuleInput) => Promise<void>;
}

/** 新建/编辑识别规则; 匹配模式每行一个 */
export const RuleForm: React.FC<RuleFormProps> = ({ initial, isEditing, onCancel, onSave }) => {
  const [form, setForm] = useState<PlatformRuleInput>(initial);
  const [patternText, setPatternText] = useState(initial.patterns.join("\n"));
  const [saving, setSaving] = useState(false);

  const patch = (next: Partial<PlatformRuleInput>): void => {
    setForm((current) => ({ ...current, ...next }));
  };

  const handleSave = async (): Promise<void> => {
    const patterns = patternText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (patterns.length === 0 || !form.platform_name.trim()) {
      toast.error("请填写至少一个匹配模式与目标平台");
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...form, patterns });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/40 p-3 sm:grid-cols-2">
      <Field label="规则名称">
        <Input
          placeholder="如 GitHub 通知"
          value={form.name}
          onChange={(event) => patch({ name: event.target.value })}
        />
      </Field>
      <Field label="目标平台">
        <Input
          placeholder="如 GitHub"
          value={form.platform_name}
          onChange={(event) => patch({ platform_name: event.target.value })}
        />
      </Field>
      <Field label="匹配字段" htmlFor="rule-field">
        <OptionSelect
          id="rule-field"
          value={form.match_field}
          onValueChange={(value) => patch({ match_field: value })}
          options={FIELD_OPTIONS}
        />
      </Field>
      <Field label="匹配方式" htmlFor="rule-type">
        <OptionSelect
          id="rule-type"
          value={form.match_type}
          onValueChange={(value) => patch({ match_type: value })}
          options={TYPE_OPTIONS}
        />
      </Field>
      <Field
        label="匹配模式（每行一个；域名模式下包含匹配可覆盖其全部子域名）"
        className="sm:col-span-2"
      >
        <Textarea
          value={patternText}
          onChange={(event) => setPatternText(event.target.value)}
          placeholder={
            form.match_type === "regex"
              ? "noreply@github\\.com$\nno-reply@github\\.com$"
              : "github.com\ngithubusercontent.com"
          }
          rows={3}
          className="font-mono text-xs"
        />
      </Field>
      <Field orientation="horizontal" label="启用">
        <Checkbox
          checked={form.enabled}
          onCheckedChange={(state) => patch({ enabled: state === true })}
        />
      </Field>
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          取消
        </Button>
        <Button disabled={saving} size="sm" onClick={() => void handleSave()}>
          {saving && <Spin size="sm" />}
          {isEditing ? "保存修改" : "创建规则"}
        </Button>
      </div>
    </div>
  );
};
