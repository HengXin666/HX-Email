import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyMedia, EmptyTitle } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import { motion } from "framer-motion";
import type React from "react";
import { useState } from "react";
import { IconKey, IconLink, IconMail, IconRefresh } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import type { EmailAccount, UsableEmail } from "../../../types";
import { BindingsTab } from "./BindingsTab";
import { DetailHeader } from "./DetailHeader";
import { MessagesTab } from "./MessagesTab";
import { useEmailDetail } from "./useEmailDetail";
import { VerifyTab } from "./VerifyTab";

type DetailTab = "messages" | "verify" | "bindings";

function TabCount({ count }: { count: number }): React.JSX.Element | null {
  if (count <= 0) return null;
  return (
    <span className="ml-1 rounded-full bg-muted px-1.5 text-[10px] tabular-nums">{count}</span>
  );
}

interface EmailDetailProps {
  email: UsableEmail | null;
  className?: string;
  headerLeading?: React.ReactNode;
}

export function EmailDetail({
  email,
  className,
  headerLeading,
}: EmailDetailProps): React.JSX.Element {
  const { accounts } = useApp();
  const [tab, setTab] = useState<DetailTab>("messages");
  const account: EmailAccount | undefined = accounts.find(
    (a: EmailAccount) => a.id === email?.email_account_id,
  );
  const detail = useEmailDetail(email, account);

  if (!email) {
    return (
      <div className={`flex items-center justify-center ${className ?? ""}`}>
        <Empty size="compact">
          <EmptyMedia variant="icon" tone="muted">
            <IconMail size={24} />
          </EmptyMedia>
          <EmptyTitle as="p">选择一个邮箱查看详情</EmptyTitle>
        </Empty>
      </div>
    );
  }

  const busy: boolean = detail.loading || detail.fetching;
  return (
    <section
      aria-label="邮箱详情"
      className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${className ?? ""}`}
    >
      <motion.div key={email.id} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <DetailHeader
          email={email}
          account={account}
          elapsed={detail.elapsed}
          fetchResult={detail.fetchResult}
          leading={headerLeading}
        />
      </motion.div>
      <Tabs
        value={tab}
        onValueChange={(value: string) => setTab(value as DetailTab)}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="flex items-center gap-1 border-b px-2 sm:gap-2 sm:px-6">
          <TabsList variant="line" className="min-w-0 overflow-x-auto">
            <TabsTrigger value="messages">
              <IconMail size={13} className="hidden sm:block" /> 邮件{" "}
              <TabCount count={detail.messages.length} />
            </TabsTrigger>
            <TabsTrigger value="verify">
              <IconKey size={13} className="hidden sm:block" /> 验证码/链接{" "}
              <TabCount count={detail.codes.length + detail.links.length} />
            </TabsTrigger>
            <TabsTrigger value="bindings">
              <IconLink size={13} className="hidden sm:block" /> 平台绑定{" "}
              <TabCount count={detail.bindings.length} />
            </TabsTrigger>
          </TabsList>
          <div className="flex-1" />
          <Button
            variant="outline"
            size="xs"
            onClick={() => void (detail.hasIMAP ? detail.fetchNow() : detail.loadData())}
            disabled={busy}
            className="shrink-0 text-brand"
            title={detail.hasIMAP ? "从 IMAP 拉取最新邮件并存入数据库" : "刷新视图"}
            aria-label={detail.hasIMAP ? "拉取" : "刷新"}
          >
            {busy ? <Spin size="sm" /> : <IconRefresh size={12} />}
            <span className="hidden sm:inline">{detail.hasIMAP ? "拉取" : "刷新"}</span>
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {detail.syncing && (
            <div className="mb-3 flex items-center gap-2 text-xs text-brand" role="status">
              <Spin size="sm" />
              正在同步最新邮件…
            </div>
          )}
          {detail.loading && detail.messages.length === 0 ? (
            <div
              className="flex flex-col items-center justify-center gap-3 py-16 text-muted-foreground"
              role="status"
            >
              <Spin />
              <span className="text-sm">正在加载邮件数据…</span>
            </div>
          ) : (
            <>
              <TabsContent value="messages">
                <MessagesTab
                  messages={detail.messages}
                  total={detail.messageTotal}
                  loadingMore={detail.loadingMore}
                  onLoadMore={
                    detail.hasIMAP && detail.messages.length < detail.messageTotal
                      ? () => void detail.loadMore()
                      : undefined
                  }
                />
              </TabsContent>
              <TabsContent value="verify">
                <VerifyTab codes={detail.codes} links={detail.links} />
              </TabsContent>
              <TabsContent value="bindings">
                <BindingsTab
                  bindings={detail.bindings}
                  emailId={email.id}
                  onChanged={() => void detail.loadData(false)}
                />
              </TabsContent>
            </>
          )}
        </div>
      </Tabs>
    </section>
  );
}
