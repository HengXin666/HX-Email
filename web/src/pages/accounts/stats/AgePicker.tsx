import { Button } from "@hx/ui/ui/button";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { IconCopy, IconSearch } from "../../../components/icons";
import type { EmailAccount } from "../../../types";
import { copyToClipboard } from "../../../utils/clipboard";
import { accountCredentialState } from "../../../utils/credential";
import { errorMessage } from "../model/errors";
import { StatsCard } from "./StatsDistributions";

function parseDays(value: string): number | undefined {
  return value.trim() ? Number(value.trim()) : undefined;
}

/** 按存活天数 (created_at) 取号 */
export function AgePicker({ providerName }: { providerName: string }): React.JSX.Element {
  const [minDays, setMinDays] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [picked, setPicked] = useState<EmailAccount[] | null>(null);
  const [picking, setPicking] = useState(false);

  const handlePick = async (): Promise<void> => {
    const min: number | undefined = parseDays(minDays);
    const max: number | undefined = parseDays(maxDays);
    if (min !== undefined && (Number.isNaN(min) || min < 0))
      return void toast.error("最小天数必须是 ≥0 的整数");
    if (max !== undefined && (Number.isNaN(max) || max < 0))
      return void toast.error("最大天数必须是 ≥0 的整数");
    if (min !== undefined && max !== undefined && min > max)
      return void toast.error("最小天数不能大于最大天数");
    setPicking(true);
    try {
      const accounts: EmailAccount[] = await api.listEmailAccounts({
        min_age_days: min,
        max_age_days: max,
      });
      setPicked(
        accounts.filter((a: EmailAccount) => (a.provider || "").toLowerCase() === providerName),
      );
    } catch (err: unknown) {
      toast.error(errorMessage(err));
      setPicked(null);
    } finally {
      setPicking(false);
    }
  };

  const copyPicked = async (): Promise<void> => {
    if (!picked || picked.length === 0) return;
    const copied: boolean = await copyToClipboard(
      picked.map((a: EmailAccount) => a.primary_address).join("\n"),
    );
    toast[copied ? "success" : "error"](
      copied ? `已复制 ${picked.length} 个邮箱地址` : "复制失败，请手动复制",
    );
  };

  const count = (state: "valid" | "invalid"): number =>
    picked?.filter((a: EmailAccount) => accountCredentialState(a) === state).length ?? 0;

  return (
    <StatsCard
      title={
        <>
          <IconSearch size={14} /> 按存活天数取号
        </>
      }
    >
      <div className="flex items-center gap-1.5">
        <Input
          size="sm"
          value={minDays}
          onChange={(e) => setMinDays(e.target.value.replace(/[^\d]/g, ""))}
          placeholder="最小天数"
          aria-label="最小天数"
          inputMode="numeric"
          className="min-w-0"
        />
        <span className="text-sm text-muted-foreground">~</span>
        <Input
          size="sm"
          value={maxDays}
          onChange={(e) => setMaxDays(e.target.value.replace(/[^\d]/g, ""))}
          placeholder="最大天数"
          aria-label="最大天数"
          inputMode="numeric"
          className="min-w-0"
        />
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handlePick()}
          disabled={picking}
          className="shrink-0"
        >
          {picking && <Spin size="sm" />}
          {picking ? "查询中" : "查询"}
        </Button>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        按初次导入时间 (created_at) 过滤; 例如取「已导入满 10 天」填最小 10 即可。
      </p>
      {picked && (
        <div className="mt-3 space-y-2 rounded-md border bg-muted p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {minDays || "不限"} ~ {maxDays || "不限"} 天
            </span>
            <span className="font-semibold tabular-nums">{picked.length} 个</span>
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="tabular-nums text-success">有效 {count("valid")}</span>
            <span className="tabular-nums text-destructive">失效 {count("invalid")}</span>
            <Button
              variant="outline"
              size="xs"
              onClick={() => void copyPicked()}
              disabled={picked.length === 0}
              className="ml-auto"
              title="复制满足条件的所有主邮箱地址"
            >
              <IconCopy size={11} /> 复制邮箱
            </Button>
          </div>
        </div>
      )}
    </StatsCard>
  );
}
