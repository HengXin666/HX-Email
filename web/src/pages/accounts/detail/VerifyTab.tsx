import { Empty, EmptyTitle } from "@hx/ui/ui/empty";
import type React from "react";
import { toast } from "sonner";
import { IconKey, IconLink } from "../../../components/icons";
import { copyText } from "../model/emails";
import type { VerificationCodeItem, VerificationLinkItem } from "../model/messages";

const TILE =
  "rounded-lg border bg-card px-3 py-2.5 text-left transition-colors duration-150 hover:border-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-ring";

function SectionTitle({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground">
      {icon} {children}
    </h3>
  );
}

interface VerifyTabProps {
  codes: VerificationCodeItem[];
  links: VerificationLinkItem[];
}

export function VerifyTab({ codes, links }: VerifyTabProps): React.JSX.Element {
  if (codes.length === 0 && links.length === 0) {
    return (
      <Empty size="compact">
        <EmptyTitle as="p">暂无验证码或链接</EmptyTitle>
      </Empty>
    );
  }
  return (
    <div className="space-y-4">
      {codes.length > 0 && (
        <section>
          <SectionTitle icon={<IconKey size={12} />}>验证码 ({codes.length})</SectionTitle>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {codes.map((c: VerificationCodeItem) => (
              <button
                type="button"
                key={c.message_id}
                className={TILE}
                onClick={() =>
                  void copyText(
                    c.code,
                    () => toast.success("验证码已复制"),
                    () => toast.error("验证码复制失败，请手动复制"),
                  )
                }
              >
                <div className="mb-0.5 text-xs text-muted-foreground">CODE</div>
                <div className="font-mono text-lg font-bold tracking-wider text-brand">
                  {c.code}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
      {links.length > 0 && (
        <section>
          <SectionTitle icon={<IconLink size={12} />}>验证链接 ({links.length})</SectionTitle>
          <div className="space-y-2">
            {links.map((l: VerificationLinkItem) => (
              <a
                key={l.message_id}
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className={`block ${TILE}`}
              >
                <div className="mb-0.5 text-xs text-muted-foreground">LINK</div>
                <div className="truncate font-mono text-xs text-brand">{l.url}</div>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
