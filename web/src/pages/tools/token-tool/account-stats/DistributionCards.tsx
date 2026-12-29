import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import type React from "react";
import type { AccountStats } from "../../../../types";
import { ERROR_CATEGORY_COLORS, PROVIDER_DISPLAY, type StatsProvider } from "./statsModel";

const pct = (part: number, whole: number): string => `${(part / whole) * 100}%`;

const Legend: React.FC<{ className: string; label: string }> = ({ className, label }) => (
  <span className="inline-flex items-center gap-1">
    <span className={`size-2 rounded-xs ${className}`} />
    {label}
  </span>
);

export const AgeDistributionCard: React.FC<{ buckets: AccountStats["age_buckets"] }> = ({
  buckets,
}) => {
  const maxTotal = Math.max(1, ...buckets.map((b) => b.valid + b.invalid + b.unknown));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">存活时间分布（按凭证状态分段）</CardTitle>
        <CardDescription className="flex gap-3 text-[11px]">
          <Legend className="bg-success" label="有效" />
          <Legend className="bg-destructive" label="失效" />
          <Legend className="bg-muted-foreground/40" label="未验证" />
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {buckets.map((bucket) => {
          const total = bucket.valid + bucket.invalid + bucket.unknown;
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
                style={{ width: total === 0 ? "4%" : pct(total, maxTotal) }}
              >
                {bucket.valid > 0 && (
                  <div className="h-full bg-success" style={{ width: pct(bucket.valid, total) }} />
                )}
                {bucket.invalid > 0 && (
                  <div
                    className="h-full bg-destructive"
                    style={{ width: pct(bucket.invalid, total) }}
                  />
                )}
                {bucket.unknown > 0 && (
                  <div
                    className="h-full bg-muted-foreground/40"
                    style={{ width: pct(bucket.unknown, total) }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
};

interface BarRowProps {
  label: string;
  swatch: React.ReactNode;
  width: string;
  barClassName: string;
  barStyle?: React.CSSProperties;
  value: React.ReactNode;
  valueClassName?: string;
}

const BarRow: React.FC<BarRowProps> = ({
  label,
  swatch,
  width,
  barClassName,
  barStyle,
  value,
  valueClassName = "w-16",
}) => (
  <div className="flex items-center gap-2">
    {swatch}
    <span className="w-24 shrink-0 truncate text-[11px] text-muted-foreground">{label}</span>
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
      <div
        className={`h-full rounded-full transition-all duration-300 ${barClassName}`}
        style={{ width, ...barStyle }}
      />
    </div>
    <span className={`shrink-0 text-right text-[11px] tabular-nums ${valueClassName}`}>
      {value}
    </span>
  </div>
);

const ValidInvalid: React.FC<{ total: number; valid: number; invalid: number }> = ({
  total,
  valid,
  invalid,
}) => (
  <>
    {total}
    <span className="text-success"> ·{valid}</span>
    <span className="text-destructive"> ·{invalid}</span>
  </>
);

export const GroupDistributionCard: React.FC<{
  groups: AccountStats["by_group"];
  ungrouped: AccountStats["ungrouped"];
}> = ({ groups, ungrouped }) => {
  const maxTotal = Math.max(1, ...groups.map((g) => g.total), ungrouped.total);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">分组分布</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {groups.map((entry) => (
          <BarRow
            key={entry.group_id}
            label={entry.name}
            swatch={
              <span
                className="inline-block size-2.5 shrink-0 rounded-xs"
                style={{ background: entry.color }}
              />
            }
            width={pct(entry.total, maxTotal)}
            barClassName="bg-primary/70"
            value={<ValidInvalid {...entry} />}
          />
        ))}
        {ungrouped.total > 0 && (
          <BarRow
            label="未分组"
            swatch={
              <span className="inline-block size-2.5 shrink-0 rounded-xs bg-muted-foreground/40" />
            }
            width={pct(ungrouped.total, maxTotal)}
            barClassName="bg-muted-foreground/40"
            value={<ValidInvalid {...ungrouped} />}
          />
        )}
        {groups.length === 0 && ungrouped.total === 0 && (
          <div className="py-4 text-center text-xs text-muted-foreground">暂无账号</div>
        )}
      </CardContent>
    </Card>
  );
};

export const ErrorCategoryCard: React.FC<{
  provider: StatsProvider;
  categories: AccountStats["error_categories"];
}> = ({ provider, categories }) => {
  const firstProvider = categories[0]?.provider;
  const items = categories.filter((e) => e.provider === firstProvider);
  const maxCount = Math.max(1, ...categories.map((e) => e.count));
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">刷新失败原因分布（近 30 天，按错误码分类）</CardTitle>
        <CardDescription className="text-[11px]">
          {PROVIDER_DISPLAY[provider]} · 不同错误码含义不同：令牌失效、应用配置、账号权限、网络等
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map((entry) => {
          const color = ERROR_CATEGORY_COLORS[entry.category] ?? ERROR_CATEGORY_COLORS.other;
          return (
            <BarRow
              key={entry.category}
              label={entry.label}
              swatch={
                <span
                  className="inline-block size-2 shrink-0 rounded-full"
                  style={{ background: color }}
                />
              }
              width={pct(entry.count, maxCount)}
              barClassName=""
              barStyle={{ background: color }}
              value={entry.count}
              valueClassName="w-8"
            />
          );
        })}
        {items.length === 0 && (
          <div className="py-2 text-[11px] text-muted-foreground">近 30 天无刷新失败</div>
        )}
      </CardContent>
    </Card>
  );
};
