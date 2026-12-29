import { StatTile } from "@hx/ui/data";
import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyDescription, EmptyTitle } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import {
  IconCheck,
  IconChevronLeft,
  IconClock,
  IconCopy,
  IconKey,
  IconLink,
  IconMail,
  IconRefresh,
} from "../../../components/icons";
import { useVisiblePolling } from "../../../hooks/useVisiblePolling";
import type { TempCode, TempMessage } from "../../../types";
import { copyToClipboard } from "../../../utils/clipboard";
import { useRequestGuard } from "../shared/useRequestGuard";
import { TempMessageCard } from "./TempMessageCard";

const POLL_MS = 15_000;

interface TempMailDetailProps {
  emailId: number;
  address: string;
  label: string;
  onBack: () => void;
}

/**
 * 选中临时邮箱的收件箱, 页面可见时每 15 秒拉一次; 只认最后一次请求
 * .agents/notes/implemented/architecture/2026-12-29-web-tools-pages-hx-ui.md
 */
export const TempMailDetail: React.FC<TempMailDetailProps> = ({
  emailId,
  address,
  label,
  onBack,
}) => {
  const [messages, setMessages] = useState<TempMessage[]>([]);
  const [codes, setCodes] = useState<TempCode[]>([]);
  const [links, setLinks] = useState<Array<{ message_id: string; url: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const beginRequest = useRequestGuard();

  const load = useCallback(async (): Promise<void> => {
    const isCurrent = beginRequest();
    setLoading(true);
    try {
      const [m, c, l] = await Promise.all([
        api.tempMessages(emailId),
        api.tempCodes(emailId),
        api.tempLinks(emailId),
      ]);
      if (!isCurrent()) return;
      setMessages(m);
      setCodes(c);
      setLinks(l);
    } catch (err: unknown) {
      if (isCurrent()) toast.error((err as { message?: string }).message || "加载失败");
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [beginRequest, emailId]);

  useEffect(() => {
    void load();
  }, [load]);
  useVisiblePolling(() => void load(), { intervalMs: POLL_MS });

  const handleCopyAddress = async (): Promise<void> => {
    if (!(await copyToClipboard(address))) {
      toast.error("复制失败，请手动复制");
      return;
    }
    setCopied(true);
    toast.success("已复制邮箱地址");
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCopyCode = async (code: string): Promise<void> => {
    const ok: boolean = await copyToClipboard(code);
    toast[ok ? "success" : "error"](ok ? "已复制" : "验证码复制失败，请手动复制");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b px-4 py-3 sm:px-6">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          aria-label="返回列表"
          onClick={onBack}
        >
          <IconChevronLeft size={16} />
        </Button>
        <span className="hidden size-10 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning sm:flex">
          <IconClock size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-semibold">{label}</div>
          <div className="flex items-center gap-1">
            <span className="truncate font-mono text-sm text-muted-foreground">{address}</span>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="复制邮箱地址"
              onClick={() => void handleCopyAddress()}
            >
              {copied ? <IconCheck size={13} className="text-success" /> : <IconCopy size={13} />}
            </Button>
          </div>
        </div>
        <Button disabled={loading} variant="outline" onClick={() => void load()}>
          {loading ? <Spin size="sm" /> : <IconRefresh size={13} />} 刷新
        </Button>
      </div>

      <div className="flex-1 space-y-5 overflow-auto p-4 sm:p-6">
        <div className="grid grid-cols-3 gap-3">
          <StatTile label="邮件" value={messages.length} icon={<IconMail size={14} />} />
          <StatTile
            label="验证码"
            value={codes.length}
            color="var(--success)"
            icon={<IconKey size={14} />}
          />
          <StatTile
            label="验证链接"
            value={links.length}
            color="var(--info)"
            icon={<IconLink size={14} />}
          />
        </div>

        {codes.length > 0 && (
          <section>
            <h4 className="mb-2 text-xs font-semibold text-muted-foreground">最新验证码</h4>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {codes.slice(0, 4).map((c) => (
                <Button
                  key={c.message_id}
                  variant="outline"
                  aria-label={`复制验证码 ${c.code}`}
                  onClick={() => void handleCopyCode(c.code)}
                  className="h-auto flex-col items-start gap-0.5 border-success/30 bg-success/5 px-4 py-3 text-success hover:bg-success/10 hover:text-success"
                >
                  <span className="flex items-center gap-1 text-xs">
                    <IconKey size={10} /> CODE
                  </span>
                  <span className="font-mono text-2xl font-bold tracking-widest">{c.code}</span>
                </Button>
              ))}
            </div>
          </section>
        )}

        <section>
          <h4 className="mb-2 text-xs font-semibold text-muted-foreground">
            收件箱 ({messages.length})
          </h4>
          {messages.length === 0 ? (
            <Empty size="compact" variant="outline">
              <EmptyTitle>等待新邮件...</EmptyTitle>
              <EmptyDescription>每 15 秒自动刷新</EmptyDescription>
            </Empty>
          ) : (
            <div className="space-y-2">
              {messages.map((m) => (
                <TempMessageCard key={m.id} message={m} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
