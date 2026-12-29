import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyTitle } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import type { DetailMessage } from "../model/messages";
import { MessageItem } from "./MessageItem";

// 邮件 HTML 暗色: 容器在 .dark 作用域里, 令牌取暗色值, 覆盖正文自带的内联颜色
const EMAIL_DARK_CSS = `
.email-body-dark, .email-body-dark * { color-scheme: dark !important; }
.email-body-dark :is(table, td, th, tr, tbody, thead, div, p, span, h1, h2, h3, h4, h5, h6, li, dl, dt, dd, section, article, header, footer) {
  background-color: transparent !important; color: var(--foreground) !important; border-color: var(--border) !important;
}
.email-body-dark :is(a, a:link, a:visited) { color: var(--brand) !important; }
.email-body-dark img { filter: brightness(0.85) contrast(0.9) !important; }
.email-body-dark hr { border-color: var(--border) !important; }
.email-body-dark blockquote { border-left-color: var(--border) !important; color: var(--muted-foreground) !important; }
.email-body-dark :is(code, pre, input, textarea, button, select) {
  background-color: var(--muted) !important; color: var(--foreground) !important; border-color: var(--border) !important;
}
`;

interface MessagesTabProps {
  messages: DetailMessage[];
  total: number;
  loadingMore: boolean;
  onLoadMore?: () => void;
}

export function MessagesTab({
  messages,
  total,
  loadingMore,
  onLoadMore,
}: MessagesTabProps): React.JSX.Element {
  const [expandedId, setExpandedId] = useState<string | number | null>(null);
  const [darkMode, setDarkMode] = useState(true);
  if (messages.length === 0) {
    return (
      <Empty size="compact">
        <EmptyTitle as="p">暂无邮件</EmptyTitle>
      </Empty>
    );
  }
  return (
    <div className="space-y-1.5">
      {darkMode && <style>{EMAIL_DARK_CSS}</style>}
      <div className="mb-1 flex items-center justify-end">
        {total > messages.length && (
          <span className="mr-auto text-xs text-muted-foreground">
            已加载 {messages.length}/{total}
          </span>
        )}
        <Button
          variant="outline"
          size="xs"
          aria-pressed={darkMode}
          onClick={() => setDarkMode((v: boolean) => !v)}
          className="aria-pressed:border-brand/30 aria-pressed:bg-brand-soft aria-pressed:text-brand"
          title={darkMode ? "关闭邮件暗色模式" : "开启邮件暗色模式"}
        >
          {darkMode ? <Moon size={12} /> : <Sun size={12} />}
          暗色模式
        </Button>
      </div>
      {messages.map((m: DetailMessage, i: number) => (
        <MessageItem
          key={m.id}
          message={m}
          index={i}
          expanded={expandedId === m.id}
          darkMode={darkMode}
          onToggle={() => setExpandedId(expandedId === m.id ? null : m.id)}
        />
      ))}
      {onLoadMore && messages.length < total && (
        <div className="flex justify-center pt-3">
          <Button disabled={loadingMore} variant="ghost" size="sm" onClick={onLoadMore}>
            {loadingMore && <Spin size="sm" />}
            加载更多邮件 ({total - messages.length})
          </Button>
        </div>
      )}
    </div>
  );
}
