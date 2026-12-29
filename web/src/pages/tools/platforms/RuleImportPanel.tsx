import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import React, { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import type { PlatformRuleInput } from "../../../types";
import { errorText } from "./recognitionModel";

interface RuleImportPanelProps {
  onImported: () => void;
}

/** 粘贴 JSON 导入规则 (数组或 {rules: []}) */
export const RuleImportPanel: React.FC<RuleImportPanelProps> = ({ onImported }) => {
  const [text, setText] = useState("");
  const [strategy, setStrategy] = useState<"skip" | "replace">("skip");
  const [importing, setImporting] = useState(false);

  const handleImport = async (): Promise<void> => {
    let parsed: PlatformRuleInput[];
    try {
      const value = JSON.parse(text);
      parsed = Array.isArray(value) ? value : Array.isArray(value?.rules) ? value.rules : [];
      if (parsed.length === 0) throw new Error("未解析到规则");
    } catch (error: unknown) {
      toast.error(errorText(error, "导入内容不是有效 JSON"));
      return;
    }
    setImporting(true);
    try {
      const result = await api.importRules(parsed, strategy);
      toast.success(
        `导入完成：新增 ${result.imported} 条` +
          (result.skipped > 0 ? `，跳过 ${result.skipped} 条` : ""),
      );
      setText("");
      onImported();
    } catch (error: unknown) {
      toast.error(errorText(error, "导入失败"));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg border bg-muted/40 p-3">
      <div className="flex items-end gap-2">
        <Field label="导入策略" htmlFor="import-strategy">
          <OptionSelect<"skip" | "replace">
            id="import-strategy"
            value={strategy}
            onValueChange={setStrategy}
            options={[
              { value: "skip", label: "跳过已存在" },
              { value: "replace", label: "替换同名平台" },
            ]}
          />
        </Field>
        <div className="flex-1" />
        <Button disabled={importing} size="sm" onClick={() => void handleImport()}>
          {importing && <Spin size="sm" />}
          开始导入
        </Button>
      </div>
      <Field label="规则 JSON">
        <Textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder='粘贴规则 JSON，如 [{"platform_name":"MySite","match_field":"domain","match_type":"contains","patterns":["mysite.com"]}]'
          rows={4}
          className="font-mono text-xs"
        />
      </Field>
    </div>
  );
};
