import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useState } from "react";
import { api } from "../../../api/client";
import { IconCheck, IconKey, IconZap } from "../../../components/icons";
import { SettingsSection, TestResult, ToggleRow } from "../SettingsControls";
import type { SettingsTabProps, TestOutcome } from "../types";

type VerificationAICardProps = Pick<SettingsTabProps, "settings" | "setSetting">;

export const VerificationAICard: React.FC<VerificationAICardProps> = ({ settings, setSetting }) => {
  const [isTesting, setIsTesting] = useState(false);
  const [result, setResult] = useState<TestOutcome | null>(null);
  const [isKeyVisible, setIsKeyVisible] = useState(false);

  const handleTest = async (): Promise<void> => {
    setIsTesting(true);
    setResult(null);
    try {
      const response = await api.testVerificationAI({
        base_url: settings.verification_ai_base_url || undefined,
        model_id: settings.verification_ai_model || undefined,
        api_key: settings.verification_ai_api_key || undefined,
      });
      setResult({
        success: response.success,
        message: response.message || (response.code ? `Code: ${response.code}` : "已测试"),
      });
    } catch (error: unknown) {
      setResult({
        success: false,
        message: error instanceof Error ? error.message : "AI 测试失败",
      });
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <SettingsSection title="验证码 AI" icon={<IconZap size={14} />}>
      <ToggleRow
        label="启用验证码 AI"
        description="自动识别验证邮件中的验证码"
        enabled={settings.verification_ai_enabled === "true"}
        onChange={(value) => setSetting("verification_ai_enabled", value ? "true" : "false")}
      />
      <Field label="Base URL">
        <Input
          value={settings.verification_ai_base_url || ""}
          onChange={(event) => setSetting("verification_ai_base_url", event.target.value)}
          placeholder="https://api.openai.com/v1"
        />
      </Field>
      <Field label="Model ID">
        <Input
          value={settings.verification_ai_model || ""}
          onChange={(event) => setSetting("verification_ai_model", event.target.value)}
          placeholder="gpt-4o-mini"
        />
      </Field>
      <div className="flex items-end gap-2">
        <Field label="API Key" className="flex-1">
          <Input
            type={isKeyVisible ? "text" : "password"}
            value={settings.verification_ai_api_key || ""}
            onChange={(event) => setSetting("verification_ai_api_key", event.target.value)}
            trailing={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={isKeyVisible ? "隐藏 API Key" : "显示 API Key"}
                aria-pressed={isKeyVisible}
                onClick={() => setIsKeyVisible((value) => !value)}
              >
                {isKeyVisible ? <IconCheck size={13} /> : <IconKey size={13} />}
              </Button>
            }
          />
        </Field>
        <Button disabled={isTesting} variant="outline" onClick={() => void handleTest()}>
          {isTesting ? <Spin size="sm" /> : <IconZap size={13} />}
          测试
        </Button>
      </div>
      <TestResult result={result} />
    </SettingsSection>
  );
};
