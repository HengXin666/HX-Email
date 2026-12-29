import { Button } from "@hx/ui/ui/button";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useState } from "react";
import { api } from "../../api/client";
import { IconCode, IconZap } from "../../components/icons";
import { SettingsSection, TestResult } from "./SettingsControls";
import type { TestOutcome } from "./types";

interface ScriptPipelineCardProps {
  settings: Record<string, string>;
  setSetting: (key: string, value: string) => void;
  isAdmin: boolean;
}

export const ScriptPipelineCard: React.FC<ScriptPipelineCardProps> = ({
  settings,
  setSetting,
  isAdmin,
}) => {
  const [isTesting, setIsTesting] = useState(false);
  const [result, setResult] = useState<TestOutcome | null>(null);

  if (!isAdmin) return null;

  const handleTest = async (): Promise<void> => {
    const path: string = settings.script_notification_path || "";
    if (!path) {
      setResult({ success: false, message: "请先填写 .sh 文件路径" });
      return;
    }
    setIsTesting(true);
    setResult(null);
    try {
      const parsedTimeout: number = Number(settings.script_notification_timeout || "15");
      setResult(await api.testScript(path, Number.isFinite(parsedTimeout) ? parsedTimeout : 15));
    } catch (testError: unknown) {
      setResult({
        success: false,
        message: testError instanceof Error ? testError.message : "脚本测试失败",
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <SettingsSection title="Shell 流水线" icon={<IconCode size={14} />}>
      <Field orientation="horizontal" label="新邮件触发 .sh 流水线">
        <Checkbox
          checked={settings.script_notification_enabled === "true"}
          onCheckedChange={(state) =>
            setSetting("script_notification_enabled", state === true ? "true" : "false")
          }
        />
      </Field>
      <Field label="脚本路径">
        <Input
          value={settings.script_notification_path || ""}
          onChange={(event) => setSetting("script_notification_path", event.target.value)}
          placeholder="/data/pipelines/new-mail.sh"
        />
      </Field>
      <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_auto]">
        <Field label="超时 (秒)">
          <Input
            type="number"
            value={settings.script_notification_timeout || "15"}
            onChange={(event) => setSetting("script_notification_timeout", event.target.value)}
          />
        </Field>
        <Button disabled={isTesting} variant="outline" onClick={() => void handleTest()}>
          {isTesting ? <Spin size="sm" /> : <IconZap size={13} />}
          测试执行
        </Button>
      </div>
      <TestResult result={result} />
    </SettingsSection>
  );
};
