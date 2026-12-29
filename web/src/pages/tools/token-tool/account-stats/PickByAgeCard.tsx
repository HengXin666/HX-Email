import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../../api/client";
import { IconCopy, IconSearch } from "../../../../components/icons";
import type { EmailAccount } from "../../../../types";
import { copyToClipboard } from "../../../../utils/clipboard";
import { accountCredentialState } from "../../../../utils/credential";
import { errorMessage } from "../tokenModel";
import type { StatsProvider } from "./statsModel";

const digitsOnly = (value: string): string => value.replace(/[^\d]/g, "");
const toDays = (value: string): number | undefined =>
  value.trim() ? Number(value.trim()) : undefined;

/** 按初次导入时间取号, 只留当前服务商的账号 */
export const PickByAgeCard: React.FC<{ provider: StatsProvider }> = ({ provider }) => {
  const [minDays, setMinDays] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [picked, setPicked] = useState<EmailAccount[] | null>(null);
  const [picking, setPicking] = useState(false);
  const providerName = provider === "microsoft" ? "outlook" : "gmail";

  const handlePick = async (): Promise<void> => {
    const min = toDays(minDays);
    const max = toDays(maxDays);
    if (min !== undefined && max !== undefined && min > max) {
      toast.error("最小天数不能大于最大天数");
      return;
    }
    setPicking(true);
    try {
      const accounts = await api.listEmailAccounts({ min_age_days: min, max_age_days: max });
      setPicked(accounts.filter((a) => (a.provider || "").toLowerCase() === providerName));
    } catch (err: unknown) {
      toast.error(errorMessage(err, "查询失败"));
      setPicked(null);
    } finally {
      setPicking(false);
    }
  };

  const handleCopy = async (): Promise<void> => {
    if (!picked || picked.length === 0) return;
    const copied = await copyToClipboard(picked.map((a) => a.primary_address).join("\n"));
    toast[copied ? "success" : "error"](
      copied ? `已复制 ${picked.length} 个邮箱地址` : "复制失败，请手动复制",
    );
  };

  const validCount = picked?.filter((a) => accountCredentialState(a) === "valid").length ?? 0;
  const invalidCount = picked?.filter((a) => accountCredentialState(a) === "invalid").length ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <IconSearch size={14} /> 按存活天数取号
        </CardTitle>
        <CardDescription className="text-[11px]">
          按初次导入时间 (created_at) 过滤; 例如取「已导入满 10 天」填最小 10 即可。
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void handlePick();
          }}
        >
          <Input
            aria-label="最小天数"
            value={minDays}
            onChange={(e) => setMinDays(digitsOnly(e.target.value))}
            placeholder="最小天数"
            inputMode="numeric"
            size="sm"
          />
          <span className="text-sm text-muted-foreground">~</span>
          <Input
            aria-label="最大天数"
            value={maxDays}
            onChange={(e) => setMaxDays(digitsOnly(e.target.value))}
            placeholder="最大天数"
            inputMode="numeric"
            size="sm"
          />
          <Button type="submit" size="sm" variant="outline" disabled={picking}>
            {picking && <Spin size="sm" />}
            {picking ? "查询中" : "查询"}
          </Button>
        </form>
        {picked && (
          <div className="space-y-2 rounded-md border bg-muted/40 p-2.5" aria-live="polite">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">
                {minDays || "不限"} ~ {maxDays || "不限"} 天
              </span>
              <span className="font-semibold tabular-nums">{picked.length} 个</span>
            </div>
            <div className="flex items-center gap-2 text-[11px]">
              <Badge variant="outline" dot="success">
                有效 {validCount}
              </Badge>
              <Badge variant="outline" dot="destructive">
                失效 {invalidCount}
              </Badge>
              <Button
                size="xs"
                variant="outline"
                className="ml-auto"
                onClick={() => void handleCopy()}
                disabled={picked.length === 0}
                title="复制满足条件的所有主邮箱地址"
              >
                <IconCopy size={11} /> 复制邮箱
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
