import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Empty, EmptyContent, EmptyTitle } from "@hx/ui/ui/empty";
import { Field } from "@hx/ui/ui/field";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { IconPlus, IconSearch } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import type { Platform, PlatformBinding } from "../../../types";
import { PlatformLogo } from "../../impl/PlatformLogo";
import { errorMessage } from "../model/errors";

const STATUS_BADGES: Record<
  string,
  { label?: string; dot: "success" | "warning" | "destructive" | "muted" }
> = {
  active: { label: "活跃", dot: "success" },
  pending_verification: { label: "待验证", dot: "warning" },
  risk: { dot: "destructive" },
  disabled: { dot: "muted" },
  archived: { dot: "muted" },
};

function BindPlatformDialog({
  open,
  emailId,
  onClose,
  onBound,
}: {
  open: boolean;
  emailId: number;
  onClose: () => void;
  onBound: () => void;
}): React.JSX.Element {
  const { platforms, refreshEmails } = useApp();
  const [platformId, setPlatformId] = useState<number | "">("");
  const selected: Platform | undefined = platforms.find((p: Platform) => p.id === platformId);

  const handleBind = async (): Promise<void> => {
    if (typeof platformId !== "number") return;
    try {
      await api.createBinding(emailId, platformId);
      toast.success("已绑定平台");
      setPlatformId("");
      onClose();
      refreshEmails();
      onBound();
    } catch (err: unknown) {
      toast.error(errorMessage(err, "平台绑定失败"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>绑定平台</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Field label="选择平台">
            <OptionSelect<number | "">
              value={platformId}
              onValueChange={setPlatformId}
              options={[
                { value: "", label: "请选择..." },
                ...platforms.map((p: Platform) => ({ value: p.id, label: p.name })),
              ]}
            />
          </Field>
          {selected && (
            <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
              <PlatformLogo name={selected.name} size="sm" />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{selected.name}</div>
                <div className="text-xs text-muted-foreground">将绑定到该平台</div>
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleBind()} disabled={!platformId}>
            绑定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface BindingsTabProps {
  bindings: PlatformBinding[];
  emailId: number;
  onChanged: () => void;
}

export function BindingsTab({ bindings, emailId, onChanged }: BindingsTabProps): React.JSX.Element {
  const [showBind, setShowBind] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeResult, setAnalyzeResult] = useState<string | null>(null);

  const handleAnalyze = async (): Promise<void> => {
    setAnalyzing(true);
    setAnalyzeResult(null);
    try {
      const results = await api.analyzeEmailPlatforms(emailId);
      if (results.length === 0) {
        toast.info("未发现可绑定的平台（仅识别已配置识别规则的平台）");
        setAnalyzeResult("未发现可绑定平台（请在「平台 → 智能识别」里配置规则）");
        return;
      }
      const bound: number = results.filter((r) => r.bindings_created > 0).length;
      toast[bound > 0 ? "success" : "info"](
        bound > 0 ? `已自动绑定 ${bound} 个平台` : "平台均已绑定过",
      );
      setAnalyzeResult(results.map((r) => `${r.platform}（${r.message_count} 封邮件）`).join("、"));
      onChanged();
    } catch (err: unknown) {
      toast.error(errorMessage(err, "分析邮件失败"));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">平台绑定</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={analyzing}
            size="sm"
            variant="outline"
            onClick={() => void handleAnalyze()}
            title="按已配置的识别规则分析该邮箱的历史邮件，自动创建并绑定命中的平台"
          >
            {analyzing ? <Spin size="sm" /> : <IconSearch size={12} />} 分析邮件并绑定
          </Button>
          <Button size="sm" variant="outline" onClick={() => setShowBind(true)}>
            <IconPlus size={12} /> 绑定平台
          </Button>
        </div>
      </div>
      {analyzeResult && (
        <Alert variant="info" className="mb-3">
          <AlertDescription>已自动识别并绑定：{analyzeResult}</AlertDescription>
        </Alert>
      )}
      {bindings.length === 0 ? (
        <Empty size="compact">
          <EmptyTitle as="p">暂无绑定</EmptyTitle>
          <EmptyContent>
            <Button size="sm" variant="ghost" onClick={() => setShowBind(true)}>
              <IconPlus size={12} /> 绑定第一个平台
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="space-y-2">
          {bindings.map((b: PlatformBinding) => {
            const badge = STATUS_BADGES[b.status] ?? { dot: "muted" as const };
            return (
              <li
                key={b.id}
                className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2.5"
              >
                <PlatformLogo name={b.platform.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{b.platform.name}</div>
                  {b.notes && (
                    <div className="truncate text-xs text-muted-foreground">{b.notes}</div>
                  )}
                </div>
                <Badge variant="outline" dot={badge.dot}>
                  {badge.label ?? b.status}
                </Badge>
              </li>
            );
          })}
        </ul>
      )}
      <BindPlatformDialog
        open={showBind}
        emailId={emailId}
        onClose={() => setShowBind(false)}
        onBound={onChanged}
      />
    </div>
  );
}
