import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Empty, EmptyTitle } from "@hx/ui/ui/empty";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { Switch } from "@hx/ui/ui/switch";
import type React from "react";
import { useState } from "react";
import { api } from "../../../api/client";
import {
  IconAlertTriangle,
  IconChevronDown,
  IconRefresh,
  IconServer,
  IconTrash,
} from "../../../components/icons";
import {
  mergeSyncedExclusions,
  splitDomainsByExclusion,
  withDomainExcluded,
  withDomainRestored,
} from "../impl/temp_mail_domains";
import { type TempMailUpstream, upstreamLabel } from "../impl/temp_mail_upstreams";
import { SettingsSection, TestResult } from "../SettingsControls";
import type { TestOutcome, Toast } from "../types";

type UpstreamPatch = Partial<Omit<TempMailUpstream, "id">>;

interface TempMailUpstreamCardProps {
  upstream: TempMailUpstream;
  index: number;
  total: number;
  /** `preferredDefault`: 同步后 Worker 给的默认域名, 供全局默认域名失效时回退。 */
  onChange: (patch: UpstreamPatch, preferredDefault?: string) => void;
  onRemove: () => void;
  onMove: (offset: -1 | 1) => void;
  toast: Toast;
}

export const TempMailUpstreamCard: React.FC<TempMailUpstreamCardProps> = ({
  upstream,
  index,
  total,
  onChange,
  onRemove,
  onMove,
  toast,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<TestOutcome | null>(null);
  const label: string = upstreamLabel(upstream, index);
  const { available, excluded: removedDomains } = splitDomainsByExclusion(
    upstream.domains,
    upstream.excluded_domains,
  );
  const missingCredentials: boolean =
    upstream.enabled && (!upstream.base_url || !upstream.admin_key);

  const handleRemoveDomain = (domain: string): void => {
    onChange({
      excluded_domains: withDomainExcluded(upstream.domains, upstream.excluded_domains, domain),
    });
  };

  const handleRestoreDomain = (domain: string): void => {
    onChange({
      excluded_domains: withDomainRestored(upstream.domains, upstream.excluded_domains, domain),
    });
  };

  const handleSync = async (): Promise<void> => {
    if (!upstream.base_url) {
      toast("请先填写 Worker URL", "error");
      return;
    }
    setIsSyncing(true);
    setSyncResult(null);
    try {
      const result = await api.syncCFDomains({
        upstream_id: upstream.id,
        worker_url: upstream.base_url,
        custom_auth: upstream.custom_auth,
      });
      const message: string = result.message || (result.success ? "域名同步成功" : "域名同步失败");
      setSyncResult({ success: result.success, message });
      if (result.success && result.domains?.length) {
        onChange(
          {
            domains: result.domains,
            excluded_domains: mergeSyncedExclusions(
              result.domains,
              upstream.excluded_domains,
              result.excluded_domains,
            ),
          },
          result.default_domain,
        );
      }
      toast(message, result.success ? "success" : "error");
    } catch (error: unknown) {
      const message: string = error instanceof Error ? error.message : "域名同步失败";
      setSyncResult({ success: false, message });
      toast(message, "error");
    } finally {
      setIsSyncing(false);
    }
  };

  const headerActions = (
    <div className="flex items-center gap-1">
      <Switch
        aria-label={`启用上游 ${label}`}
        checked={upstream.enabled}
        onCheckedChange={(enabled) => onChange({ enabled })}
        className="mr-1"
      />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`上移上游 ${label}`}
        disabled={index === 0}
        onClick={() => onMove(-1)}
      >
        <IconChevronDown size={12} className="rotate-180" />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`下移上游 ${label}`}
        disabled={index === total - 1}
        onClick={() => onMove(1)}
      >
        <IconChevronDown size={12} />
      </Button>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="icon-sm" aria-label={`删除上游 ${label}`}>
            <IconTrash size={12} />
          </Button>
        }
        tone="destructive"
        title={`删除上游「${label}」?`}
        description="用它创建的临时邮箱将无法再收信。"
        confirmLabel="删除"
        onConfirm={onRemove}
      />
    </div>
  );

  return (
    <SettingsSection title={label} icon={<IconServer size={14} />} action={headerActions}>
      <Field label="名称 (可选)">
        <Input
          value={upstream.name}
          onChange={(event) => onChange({ name: event.target.value })}
          placeholder="例如: 主 Worker"
        />
      </Field>
      <Field label="Worker URL">
        <Input
          type="url"
          value={upstream.base_url}
          onChange={(event) => onChange({ base_url: event.target.value })}
          placeholder="https://worker.example.workers.dev"
        />
      </Field>
      <Field label="Admin Key">
        <Input
          type="password"
          value={upstream.admin_key}
          onChange={(event) => onChange({ admin_key: event.target.value })}
        />
      </Field>
      <Field label="PASSWORDS (Custom Auth，可选)">
        <Input
          type="password"
          value={upstream.custom_auth}
          onChange={(event) => onChange({ custom_auth: event.target.value })}
        />
      </Field>
      {missingCredentials && (
        <Alert variant="warning">
          <IconAlertTriangle size={14} />
          <AlertDescription className="text-xs">
            已启用的上游必须填写 Worker URL 和 Admin Key，否则无法保存；暂时不用可先关闭。
          </AlertDescription>
        </Alert>
      )}
      <Button disabled={isSyncing} variant="outline" onClick={() => void handleSync()}>
        {isSyncing ? <Spin size="sm" /> : <IconRefresh size={13} />}
        同步并测试
      </Button>
      <TestResult result={syncResult} />

      {upstream.domains.length === 0 ? (
        <Empty variant="outline" size="compact">
          <EmptyTitle as="p">尚未从 Worker 同步域名</EmptyTitle>
        </Empty>
      ) : available.length === 0 ? (
        <Alert variant="warning">
          <IconAlertTriangle size={14} />
          <AlertDescription className="text-xs">
            该上游的域名都已被删除，它不会再用于新建临时邮箱。
          </AlertDescription>
        </Alert>
      ) : (
        <ul className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
          {available.map((domain) => (
            <li
              key={domain}
              className="flex min-w-0 items-center gap-1 rounded-sm border bg-muted/40 py-0.5 pr-1 pl-2.5"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{domain}</span>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`删除域名 ${domain}`}
                title="删除域名（不再参与轮换）"
                onClick={() => handleRemoveDomain(domain)}
                className="shrink-0 text-muted-foreground hover:text-destructive"
              >
                <IconTrash size={12} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {removedDomains.length > 0 && (
        <div className="space-y-1.5 border-t pt-3">
          <div className="text-xs font-medium text-muted-foreground">
            已删除的域名 ({removedDomains.length})
          </div>
          <ul className="space-y-1.5">
            {removedDomains.map((domain) => (
              <li
                key={domain}
                className="flex min-w-0 items-center gap-2 rounded-sm border border-dashed bg-muted/40 py-1 pr-1 pl-2.5"
              >
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground line-through">
                  {domain}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`恢复域名 ${domain}`}
                  onClick={() => handleRestoreDomain(domain)}
                >
                  <IconRefresh size={12} /> 恢复
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </SettingsSection>
  );
};
