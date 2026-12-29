import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { ToggleGroup, ToggleGroupItem } from "@hx/ui/ui/toggle-group";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { IconKey, IconRefresh, IconX } from "../../../components/icons";
import type { TokenConfig, TokenPrepareResult } from "../../../types";
import { normalizeScope, parseScopes, SCOPE_PRESETS } from "./tokenModel";

interface MicrosoftConfigCardProps {
  config: TokenConfig;
  onConfigChange: (next: TokenConfig) => void;
  prepared: TokenPrepareResult | null;
  busy: string | null;
  onReload: () => void;
  onSave: () => void;
  onPrepare: () => void;
}

export const MicrosoftConfigCard: React.FC<MicrosoftConfigCardProps> = ({
  config,
  onConfigChange,
  prepared,
  busy,
  onReload,
  onSave,
  onPrepare,
}) => {
  const [scopeEntry, setScopeEntry] = useState("");
  const scopes = parseScopes(config.scope);
  const patch = (next: Partial<TokenConfig>): void => onConfigChange({ ...config, ...next });

  const addScope = (): void => {
    patch({ scope: normalizeScope(`${config.scope} ${scopeEntry}`) });
    setScopeEntry("");
  };
  const removeScope = (scope: string): void => {
    patch({ scope: normalizeScope(scopes.filter((item) => item !== scope).join(" ")) });
  };
  const setPreset = (preset: string): void => {
    if (preset !== "graph" && preset !== "imap") return;
    patch({ scope: SCOPE_PRESETS[preset].join(" "), mode: preset });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <IconKey size={14} /> OAuth 配置
        </CardTitle>
        <CardAction>
          <Button variant="ghost" onClick={onReload}>
            <IconRefresh size={14} /> 刷新
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="Client ID">
            <Input
              value={config.client_id}
              onChange={(e) => patch({ client_id: e.target.value })}
            />
          </Field>
          <Field label="Redirect URI">
            <Input
              value={config.redirect_uri}
              onChange={(e) => patch({ redirect_uri: e.target.value })}
            />
          </Field>
          <Field label="Tenant">
            <Input value="consumers" readOnly />
          </Field>
          <Field label="Scope 预设">
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              aria-label="Scope 预设"
              value={config.mode === "imap" ? "imap" : "graph"}
              onValueChange={setPreset}
            >
              <ToggleGroupItem value="imap">IMAP</ToggleGroupItem>
              <ToggleGroupItem value="graph">Graph 邮件</ToggleGroupItem>
            </ToggleGroup>
          </Field>
        </div>

        <Field
          label="Scope"
          description="默认使用 Graph 邮件预设：offline_access + Mail.Read + Mail.Send；旧 Token 需要重新授权后才能发信。"
        >
          <div className="min-w-0 space-y-2 rounded-lg border bg-muted/40 p-3">
            <ul className="flex flex-wrap gap-2" aria-label="已选 scope">
              {scopes.map((scope) => (
                <li key={scope} className="min-w-0 max-w-full">
                  <Badge variant="outline" className="max-w-full gap-1">
                    <span className="min-w-0 truncate font-mono" title={scope}>
                      {scope}
                    </span>
                    {scope === "offline_access" ? (
                      <span className="text-muted-foreground">锁定</span>
                    ) : (
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`移除 ${scope}`}
                        onClick={() => removeScope(scope)}
                      >
                        <IconX size={11} />
                      </Button>
                    )}
                  </Badge>
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Input
                aria-label="添加 scope"
                value={scopeEntry}
                onChange={(e) => setScopeEntry(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && scopeEntry.trim()) addScope();
                }}
                placeholder="输入 scope，支持空格 / 逗号 / 分号分隔"
                className="min-w-0 flex-1"
              />
              <Button variant="outline" onClick={addScope} disabled={!scopeEntry.trim()}>
                添加
              </Button>
            </div>
          </div>
        </Field>

        <Field orientation="horizontal" label="强制重新授权">
          <Checkbox
            checked={config.prompt_consent}
            onCheckedChange={(state) => patch({ prompt_consent: state === true })}
          />
        </Field>

        <div className="flex flex-wrap gap-2">
          <Button disabled={busy === "config"} variant="outline" onClick={onSave}>
            {busy === "config" && <Spin size="sm" />}
            保存配置
          </Button>
          <Button disabled={busy === "prepare"} onClick={onPrepare}>
            {busy === "prepare" && <Spin size="sm" />}
            生成授权链接
          </Button>
        </div>

        {prepared && (
          <div className="space-y-2 rounded-lg border border-info/30 bg-info/5 p-3">
            <CopyField
              label="授权链接"
              value={prepared.authorize_url}
              showLabel
              copyLabel="复制链接"
              onCopy={() => toast.success("授权链接已复制")}
            />
            <div className="text-xs text-muted-foreground">
              state: <span className="font-mono">{prepared.state}</span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
