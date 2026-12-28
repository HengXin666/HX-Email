import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type React from "react";
import { toast } from "sonner";
import { IconClock, IconCopy, IconMail, IconUser } from "../../../components/icons";
import { looksLikeHtml, sanitizeHtml } from "../../../utils/html";
import { formatDateTimeFull, formatRelativeTime } from "../../../utils/time";
import { tint } from "../../../utils/tint";
import { PlatformLogo } from "../../impl/PlatformLogo";
import { copyText } from "../model/emails";
import {
  type DetailMessage,
  getMessagePreview,
  RECIPIENT_LABELS,
  type RecipientKind,
} from "../model/messages";

const RECIPIENT_COLORS: Record<RecipientKind, string> = {
  alias: "var(--chart-4)",
  primary: "var(--info)",
  other: "var(--muted-foreground)",
};

function RecipientTag({ kind, long }: { kind: RecipientKind; long?: boolean }): React.JSX.Element {
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-sm px-1 py-px text-[10px] font-medium"
      style={tint(RECIPIENT_COLORS[kind])}
      title={long ? undefined : "该邮件投递到的邮箱类型 (按收件人地址判定)"}
    >
      {long ? RECIPIENT_LABELS[kind].long : RECIPIENT_LABELS[kind].short}
    </span>
  );
}

function MessageBody({
  message,
  darkMode,
}: {
  message: DetailMessage;
  darkMode: boolean;
}): React.JSX.Element {
  const html: string | undefined =
    message.html || (looksLikeHtml(message.text) ? message.text : undefined);
  return (
    <div
      className={`mt-3 max-h-96 overflow-y-auto rounded-lg bg-muted p-3 text-sm leading-relaxed break-words ${
        darkMode && html ? "dark email-body-dark bg-background text-foreground" : ""
      }`}
    >
      {html ? (
        <div
          className="max-w-full break-words [overflow-wrap:break-word]"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: sanitized
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
        />
      ) : (
        <div className="whitespace-pre-wrap">{message.text || "(无正文)"}</div>
      )}
    </div>
  );
}

interface MessageItemProps {
  message: DetailMessage;
  index: number;
  expanded: boolean;
  darkMode: boolean;
  onToggle: () => void;
}

export function MessageItem({
  message: m,
  index,
  expanded,
  darkMode,
  onToggle,
}: MessageItemProps): React.JSX.Element {
  const time: string = m.received_at || m.created_at || "";
  const handleCopyCode = (event: React.MouseEvent): void => {
    event.stopPropagation();
    void copyText(
      m.verification_code || "",
      () => toast.success("验证码已复制"),
      () => toast.error("验证码复制失败，请手动复制"),
    );
  };
  return (
    <motion.article
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 8) * 0.015 }}
      data-expanded={expanded || undefined}
      className="rounded-lg border bg-card transition-colors duration-150 hover:border-ring data-[expanded]:border-brand/40 data-[expanded]:bg-background data-[expanded]:shadow-xs"
    >
      {/* 整行点击展开 (鼠标); 主题按钮负责键盘 */}
      <div className="flex cursor-pointer items-center gap-3 px-3 py-2.5" onClick={onToggle}>
        <div title={m.from_address || "未知发件人"} aria-label={m.from_address || "未知发件人"}>
          <PlatformLogo name={m.from_address} size="sm" className="size-9" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggle();
              }}
              aria-expanded={expanded}
              className="min-w-0 flex-1 truncate text-left font-medium focus-visible:outline-2 focus-visible:outline-ring data-[expanded]:text-brand"
              data-expanded={expanded || undefined}
            >
              {m.subject || "(无主题)"}
            </button>
            {m.folder === "junk" && (
              <span
                title="该邮件来自垃圾邮件箱"
                className="inline-flex shrink-0 items-center rounded-sm bg-warning/15 px-1 py-px text-[10px] font-medium text-warning"
              >
                垃圾邮件
              </span>
            )}
            {m.verification_code && (
              <button
                type="button"
                aria-label={`复制验证码 ${m.verification_code}`}
                title="点击复制验证码"
                onClick={handleCopyCode}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-brand/30 bg-brand-soft px-2 py-0.5 font-mono text-xs font-semibold tracking-wider text-brand transition-colors duration-150 hover:border-brand focus-visible:outline-2 focus-visible:outline-ring"
              >
                {m.verification_code}
                <IconCopy size={11} />
              </button>
            )}
            {time && (
              <span className="shrink-0 whitespace-nowrap text-[10px] text-muted-foreground">
                {formatRelativeTime(time)}
              </span>
            )}
          </div>
          {!expanded && (
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              {m.recipient_kind && <RecipientTag kind={m.recipient_kind} />}
              <span className="truncate">{getMessagePreview(m.text) || "(无正文)"}</span>
            </div>
          )}
        </div>
        <ChevronDown
          aria-hidden="true"
          className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
        />
      </div>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="mx-3 border-t px-3 pt-0 pb-3">
              {(m.from_email || m.recipient_address) && (
                <div className="mt-3 flex flex-col gap-1 text-xs text-muted-foreground">
                  {m.from_email && (
                    <div className="flex items-center gap-1.5">
                      <IconUser size={11} className="shrink-0" />
                      <span className="truncate">
                        发件人：<span className="font-mono text-foreground">{m.from_email}</span>
                      </span>
                    </div>
                  )}
                  {m.recipient_address && (
                    <div className="flex items-center gap-1.5">
                      <IconMail size={11} className="shrink-0" />
                      <span className="truncate">
                        收件人：
                        <span className="font-mono text-foreground">{m.recipient_address}</span>
                      </span>
                      {m.recipient_kind && <RecipientTag kind={m.recipient_kind} long />}
                    </div>
                  )}
                </div>
              )}
              <MessageBody message={m} darkMode={darkMode} />
              {m.received_at && (
                <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <IconClock size={10} />
                  收到时间: {formatDateTimeFull(m.received_at)}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
