import { Button } from "@hx/ui/ui/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemMeta,
  ItemTitle,
} from "@hx/ui/ui/item";
import { Tabs, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import React, { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  IconChevronRight,
  IconCode,
  IconDatabase,
  IconKey,
  IconLink,
  IconMail,
  IconRefresh,
} from "../../components/icons";
import type {
  ActivityStats,
  EmailAccount,
  Group,
  LatestMailMessage,
  Overview,
  Platform,
  PoolStats,
  UsableEmail,
  VerificationStats,
} from "../../types";
import { OverviewEmailList } from "./OverviewEmailList";
import { OverviewLatestMail } from "./OverviewLatestMail";
import { OperationPanel, OverviewMetrics, PaneHeader } from "./OverviewWorkbenchWidgets";

interface OverviewWorkbenchProps {
  overview: Overview | null;
  emails: UsableEmail[];
  groups: Group[];
  platforms: Platform[];
  accounts: EmailAccount[];
  verificationStats: VerificationStats | null;
  poolStats: PoolStats | null;
  activityStats: ActivityStats | null;
  latestMessages: LatestMailMessage[];
  statsLoading: boolean;
  onRefreshStats: () => Promise<void>;
  onNavigate: (path: string) => void;
}

type MailView = "latest" | "emails";

interface FlowStep {
  key: string;
  title: string;
  desc: string;
  metric: string;
  path: string;
  icon: React.FC<{ size?: number; className?: string }>;
  tone: string;
}

/**
 * 视图与选中邮箱在查询串
 * .agents/notes/implemented/architecture/2026-12-29-web-overview-public-pages-hx-ui.md
 */
export const OverviewWorkbench: React.FC<OverviewWorkbenchProps> = ({
  overview,
  emails,
  groups,
  platforms,
  accounts,
  verificationStats,
  poolStats,
  activityStats,
  latestMessages,
  statsLoading,
  onRefreshStats,
  onNavigate,
}) => {
  const [params, setParams] = useSearchParams();
  const visibleEmails = useMemo(
    () => emails.filter((email) => email.kind !== "alias" && email.status !== "archived"),
    [emails],
  );
  const mailView: MailView = params.get("view") === "emails" ? "emails" : "latest";
  const requestedId = Number(params.get("email"));
  const selectedEmail =
    visibleEmails.find((email) => email.id === requestedId) ?? visibleEmails[0] ?? null;
  const selectedEmailId = selectedEmail?.id ?? null;

  const setMailView = (view: string): void => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (view === "emails") next.set("view", "emails");
      else next.delete("view");
      return next;
    });
  };
  const selectEmail = (emailId: number): void => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("email", String(emailId));
        return next;
      },
      { replace: true },
    );
  };

  const activeEmails = visibleEmails.filter((email) => email.status === "active").length;
  const tempEmails = visibleEmails.filter((email) => email.kind === "temp").length;
  const flowSteps: FlowStep[] = [
    {
      key: "usable-email",
      title: "可用邮箱",
      desc: "分组、标签、邮件与验证码",
      metric: `${activeEmails}/${visibleEmails.length}`,
      path: "/accounts",
      icon: IconMail,
      tone: "bg-info/10 text-info",
    },
    {
      key: "verification",
      title: "验证码",
      desc: "读取历史、链接与最新邮件",
      metric: `${verificationStats?.today_extractions ?? 0} 今日`,
      path: "/accounts",
      icon: IconKey,
      tone: "bg-warning/10 text-warning",
    },
    {
      key: "bindings",
      title: "平台绑定",
      desc: "平台注册态与邮箱映射",
      metric: `${overview?.binding_count ?? 0} 绑定`,
      path: "/platforms",
      icon: IconLink,
      tone: "bg-success/10 text-success",
    },
    {
      key: "pool",
      title: "邮箱池",
      desc: "可用、已领、冷却、退役",
      metric: `${poolStats?.available ?? overview?.pool_available_count ?? 0} 可用`,
      path: "/pool-admin",
      icon: IconDatabase,
      tone: "bg-chart-1/10 text-chart-1",
    },
    {
      key: "api",
      title: "API 接入",
      desc: "REST 集成与外部领取",
      metric: "42 端点",
      path: "/api",
      icon: IconCode,
      tone: "bg-chart-3/10 text-chart-3",
    },
  ];

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 md:p-6 lg:overflow-hidden xl:p-8">
      <div className="mx-auto flex min-h-full max-w-[1600px] flex-col gap-6 lg:h-full lg:min-h-0">
        <OverviewMetrics
          overview={overview}
          visibleEmailCount={visibleEmails.length}
          tempEmailCount={tempEmails}
          accountCount={accounts.length}
        />

        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card text-card-foreground lg:flex-1 lg:flex-row">
          <aside className="shrink-0 border-b lg:w-72 lg:border-r lg:border-b-0">
            <PaneHeader title="资源流程">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => void onRefreshStats()}
                disabled={statsLoading}
                aria-label="刷新统计"
                title="刷新统计"
              >
                <IconRefresh size={14} className={statsLoading ? "animate-spin" : ""} />
              </Button>
            </PaneHeader>
            <ItemGroup roving size="lg" className="gap-1 p-3">
              {flowSteps.map((step) => (
                <Item key={step.key} asChild interactive>
                  <button type="button" onClick={() => onNavigate(step.path)}>
                    <ItemMedia variant="icon" className={`rounded-md ${step.tone}`}>
                      <step.icon size={15} />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{step.title}</ItemTitle>
                      <ItemDescription>{step.desc}</ItemDescription>
                    </ItemContent>
                    <ItemMeta className="flex-row items-center gap-1">
                      {step.metric}
                      <IconChevronRight size={13} className="opacity-60" />
                    </ItemMeta>
                  </button>
                </Item>
              ))}
            </ItemGroup>
          </aside>

          <section className="flex min-h-[320px] min-w-0 flex-1 flex-col" aria-label="邮件">
            <div className="flex min-h-14 flex-col items-stretch justify-between gap-3 border-b px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">
                  {mailView === "latest" ? "所有邮箱的最新邮件" : "可用邮箱主工作区"}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {mailView === "latest"
                    ? "按收取时间汇总，选中邮件后可继续处理对应可用邮箱"
                    : "选中邮箱后在右侧执行验证码、平台绑定、邮箱池和 API 下一步"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Tabs value={mailView} onValueChange={setMailView}>
                  <TabsList>
                    <TabsTrigger value="latest">最新邮件</TabsTrigger>
                    <TabsTrigger value="emails">邮箱</TabsTrigger>
                  </TabsList>
                </Tabs>
                <Button variant="outline" size="sm" onClick={() => onNavigate("/accounts")}>
                  <IconMail size={13} /> 打开工作台
                </Button>
              </div>
            </div>
            <div className="min-w-0 flex-1 overflow-auto">
              {mailView === "latest" ? (
                <OverviewLatestMail
                  messages={latestMessages}
                  selectedEmailId={selectedEmailId}
                  onSelectEmail={selectEmail}
                />
              ) : (
                <OverviewEmailList
                  emails={visibleEmails}
                  accounts={accounts}
                  selectedEmailId={selectedEmailId}
                  onSelectEmail={selectEmail}
                />
              )}
            </div>
          </section>

          <OperationPanel
            selectedEmail={selectedEmail}
            groups={groups}
            platforms={platforms}
            activityStats={activityStats}
            onNavigate={onNavigate}
          />
        </div>
      </div>
    </div>
  );
};
