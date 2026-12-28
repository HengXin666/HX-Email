import { Card } from "@hx/ui/ui/card";
import type React from "react";
import type { AccountStats } from "../../../types";

const ERROR_CATEGORY_COLORS: Record<string, string> = {
  token_expired: "var(--destructive)",
  app_config: "var(--warning)",
  account_access: "var(--chart-3)",
  network: "var(--chart-4)",
  other: "var(--muted-foreground)",
};

export function StatsCard({
  title,
  children,
}: {
  title: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <Card className="block gap-0 p-4">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">{title}</h3>
      {children}
    </Card>
  );
}

const TONES = {
  neutral: "text-foreground",
  success: "text-success",
  danger: "text-destructive",
  muted: "text-muted-foreground",
} as const;

export function StatCard({
  label,
  value,
  tone = "neutral",
  icon,
}: {
  label: string;
  value: number;
  tone?: keyof typeof TONES;
  icon: React.ReactNode;
}): React.JSX.Element {
  return (
    <Card className="block gap-0 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        {icon}
      </div>
      <div className={`mt-1 text-2xl font-semibold tabular-nums ${TONES[tone]}`}>{value}</div>
    </Card>
  );
}

function Legend({ className, label }: { className: string; label: string }): React.JSX.Element {
  return (
    <span className="mr-3 inline-flex items-center gap-1">
      <span className={`size-2 rounded-xs ${className}`} />
      {label}
    </span>
  );
}

export function AgeBuckets({
  buckets,
}: {
  buckets: AccountStats["age_buckets"];
}): React.JSX.Element {
  const max: number = Math.max(1, ...buckets.map((b) => b.valid + b.invalid + b.unknown));
  return (
    <StatsCard title="存活时间分布（按凭证状态分段）">
      <div className="-mt-2 mb-3 text-[11px] text-muted-foreground">
        <Legend className="bg-success" label="有效" />
        <Legend className="bg-destructive" label="失效" />
        <Legend className="bg-muted-foreground/40" label="未验证" />
      </div>
      <div className="space-y-2.5">
        {buckets.map((bucket) => {
          const total: number = bucket.valid + bucket.invalid + bucket.unknown;
          const part = (n: number): string => `${(n / total) * 100}%`;
          return (
            <div key={bucket.label}>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground">{bucket.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  有效 {bucket.valid} · 失效 {bucket.invalid} · 未验证 {bucket.unknown}
                </span>
              </div>
              <div
                className="flex h-2 overflow-hidden rounded-full bg-muted transition-all duration-300"
                style={{ width: total === 0 ? "4%" : `${(total / max) * 100}%` }}
              >
                {bucket.valid > 0 && (
                  <div className="h-full bg-success" style={{ width: part(bucket.valid) }} />
                )}
                {bucket.invalid > 0 && (
                  <div className="h-full bg-destructive" style={{ width: part(bucket.invalid) }} />
                )}
                {bucket.unknown > 0 && (
                  <div
                    className="h-full bg-muted-foreground/40"
                    style={{ width: part(bucket.unknown) }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </StatsCard>
  );
}

function BarRow({
  dot,
  label,
  ratio,
  barClass,
  barColor,
  value,
}: {
  dot: React.ReactNode;
  label: string;
  ratio: number;
  barClass?: string;
  barColor?: string;
  value: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      {dot}
      <span className="w-24 shrink-0 truncate text-[11px] text-muted-foreground">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass ?? ""}`}
          style={{ width: `${ratio * 100}%`, background: barColor }}
        />
      </div>
      {value}
    </div>
  );
}

function GroupValue({
  total,
  valid,
  invalid,
}: {
  total: number;
  valid: number;
  invalid: number;
}): React.JSX.Element {
  return (
    <span className="w-16 shrink-0 text-right text-[11px] tabular-nums">
      {total}
      <span className="text-success"> ·{valid}</span>
      <span className="text-destructive"> ·{invalid}</span>
    </span>
  );
}

export function GroupDistribution({ stats }: { stats: AccountStats }): React.JSX.Element {
  const max: number = Math.max(1, ...stats.by_group.map((g) => g.total), stats.ungrouped.total);
  return (
    <StatsCard title="分组分布">
      <div className="space-y-2">
        {stats.by_group.map((entry) => (
          <BarRow
            key={entry.group_id}
            dot={
              <span
                className="inline-block size-2.5 shrink-0 rounded-xs"
                style={{ background: entry.color }}
              />
            }
            label={entry.name}
            ratio={entry.total / max}
            barClass="bg-brand/70"
            value={<GroupValue {...entry} />}
          />
        ))}
        {stats.ungrouped.total > 0 && (
          <BarRow
            dot={
              <span className="inline-block size-2.5 shrink-0 rounded-xs bg-muted-foreground/40" />
            }
            label="未分组"
            ratio={stats.ungrouped.total / max}
            barClass="bg-border"
            value={<GroupValue {...stats.ungrouped} />}
          />
        )}
        {stats.by_group.length === 0 && stats.ungrouped.total === 0 && (
          <div className="py-4 text-center text-xs text-muted-foreground">暂无账号</div>
        )}
      </div>
    </StatsCard>
  );
}

export function ErrorDistribution({
  stats,
  providerLabel,
}: {
  stats: AccountStats;
  providerLabel: string;
}): React.JSX.Element {
  // 只展示首个服务商 (接口已按当前服务商筛选)
  const first: string | undefined = stats.error_categories[0]?.provider;
  const items = stats.error_categories.filter((e) => e.provider === first);
  const max: number = Math.max(1, ...stats.error_categories.map((e) => e.count));
  return (
    <StatsCard title="刷新失败原因分布（近 30 天，按错误码分类）">
      <div className="-mt-2 mb-3 text-[11px] text-muted-foreground">
        {providerLabel} · 不同错误码含义不同：令牌失效、应用配置、账号权限、网络等
      </div>
      <div className="space-y-2">
        {items.map((entry) => {
          const color: string = ERROR_CATEGORY_COLORS[entry.category] ?? "var(--muted-foreground)";
          return (
            <BarRow
              key={entry.category}
              dot={
                <span
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{ background: color }}
                />
              }
              label={entry.label}
              ratio={entry.count / max}
              barColor={color}
              value={
                <span className="w-8 shrink-0 text-right text-[11px] tabular-nums">
                  {entry.count}
                </span>
              }
            />
          );
        })}
        {items.length === 0 && (
          <div className="py-2 text-[11px] text-muted-foreground">近 30 天无刷新失败</div>
        )}
      </div>
    </StatsCard>
  );
}
