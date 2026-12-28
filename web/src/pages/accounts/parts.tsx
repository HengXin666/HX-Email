import { toast } from "sonner";
import type { UsableEmail } from "../../types";
import { tint } from "../../utils/tint";
import { PlatformLogo } from "../impl/PlatformLogo";
import { COPY_FAILED } from "./constants";
import { copyText } from "./model/emails";

const KNOWN_PROVIDERS: readonly string[] = ["gmail", "google", "outlook", "hotmail", "microsoft"];

interface EmailAvatarProps {
  email: UsableEmail;
  size?: "sm" | "md";
}

/** 服务商图标, 底色取分组色 */
export function EmailAvatar({ email, size = "md" }: EmailAvatarProps): React.JSX.Element {
  const provider: string = (email.provider || "").toLowerCase();
  const name: string = KNOWN_PROVIDERS.includes(provider)
    ? provider
    : email.address || (email.kind === "temp" ? "temp-mail" : "email");
  return (
    <div
      className={`flex shrink-0 items-center justify-center border ${
        size === "sm" ? "size-9 rounded-lg" : "size-12 rounded-xl"
      }`}
      style={tint(email.group?.color || "var(--brand)")}
    >
      <PlatformLogo name={name} size={size} className="h-full w-full rounded-lg border-0" />
    </div>
  );
}

export function copyAlias(address: string): void {
  void copyText(
    address,
    () => toast.success("已复制别名邮箱"),
    () => toast.error(COPY_FAILED),
  );
}

interface AliasChipsProps {
  aliases: UsableEmail[];
  className?: string;
}

export function AliasChips({ aliases, className }: AliasChipsProps): React.JSX.Element | null {
  if (aliases.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1.5 ${className ?? ""}`}>
      {aliases.map((alias: UsableEmail) => (
        <button
          type="button"
          key={alias.id}
          onClick={() => copyAlias(alias.address)}
          className="inline-flex items-center gap-1.5 rounded-md border bg-muted px-2 py-1 text-xs text-muted-foreground transition-colors duration-150 hover:border-brand/40 hover:text-brand"
          title="点击复制别名邮箱"
        >
          <span aria-hidden="true">#</span>
          <span className="font-mono">{alias.address}</span>
        </button>
      ))}
    </div>
  );
}

interface ColorDotProps {
  color: string;
  className?: string;
}

export function ColorDot({ color, className }: ColorDotProps): React.JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`inline-block size-2 shrink-0 rounded-xs ${className ?? ""}`}
      style={{ background: color }}
    />
  );
}
