import type { StoredEmailMessage, VerificationMatch } from "../../../types";

export type RecipientKind = "primary" | "alias" | "other";

export interface DetailMessage {
  id: number | string;
  from_address: string;
  from_email?: string;
  recipient_address?: string;
  /** 收件人命中账号下的主邮箱/别名; other 表示未命中 */
  recipient_kind?: RecipientKind;
  subject: string;
  text: string;
  html?: string;
  verification_code?: string | null;
  received_at?: string;
  created_at?: string;
  /** junk = 垃圾邮件箱 */
  folder?: string;
}

export interface VerificationCodeItem {
  message_id: string;
  code: string;
}

export interface VerificationLinkItem {
  message_id: string;
  url: string;
}

interface AddressKind {
  address: string;
  kind: string;
}

/** 小写 + 去 +tag, Gmail 去点 (与后端 delivery 规则一致) */
function normalizeDeliveryAddress(value: string): string {
  const raw: string = value.trim().toLowerCase();
  if (!raw.includes("@")) return raw;
  const at: number = raw.lastIndexOf("@");
  let local: string = raw.slice(0, at);
  const domain: string = raw.slice(at + 1);
  if (local.includes("+")) local = local.slice(0, local.indexOf("+"));
  const isGmail: boolean = domain === "gmail.com" || domain === "googlemail.com";
  return `${isGmail ? local.replace(/\./g, "") : local}@${isGmail ? "gmail.com" : domain}`;
}

function recipientAddresses(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g) ?? [];
}

/** 按收件人判断投递到账号下的哪个地址 */
function resolveRecipientKind(
  recipient: string | undefined,
  usableEmails: AddressKind[],
): RecipientKind | undefined {
  if (!recipient) return undefined;
  const addresses: string[] = recipientAddresses(recipient);
  if (addresses.length === 0) return undefined;
  for (const address of addresses) {
    const normalized: string = normalizeDeliveryAddress(address);
    const hit: AddressKind | undefined = usableEmails.find(
      (email: AddressKind) => normalizeDeliveryAddress(email.address) === normalized,
    );
    if (hit) return hit.kind === "primary" ? "primary" : hit.kind === "alias" ? "alias" : "other";
  }
  return "other";
}

export function mapStoredMessages(
  messages: StoredEmailMessage[],
  usableEmails: AddressKind[],
): DetailMessage[] {
  return messages.map((message: StoredEmailMessage) => ({
    id: message.id,
    from_address: message.from_address || "—",
    from_email: message.from_email || "",
    recipient_address: message.recipient_address || "",
    recipient_kind: resolveRecipientKind(message.recipient_address, usableEmails),
    subject: message.subject || "(无主题)",
    text: message.body || "",
    html: message.body_html || "",
    verification_code: message.verification_code,
    received_at: message.received_at || message.created_at || "",
    created_at: message.created_at,
    folder: message.folder || "inbox",
  }));
}

export function newestHistoryMatches(matches: VerificationMatch[]): VerificationMatch[] {
  return [...matches].reverse();
}

export function mapCodeItems(matches: VerificationMatch[]): VerificationCodeItem[] {
  return newestHistoryMatches(matches)
    .filter((match: VerificationMatch) => !!match.code)
    .map((match: VerificationMatch, index: number) => ({
      message_id: `v_${index}`,
      code: match.code || "",
    }));
}

export function mapLinkItems(matches: VerificationMatch[]): VerificationLinkItem[] {
  return newestHistoryMatches(matches)
    .filter((match: VerificationMatch) => !!match.link)
    .map((match: VerificationMatch, index: number) => ({
      message_id: `v_${index}`,
      url: match.link || "",
    }));
}

export function getMessagePreview(text: string): string {
  return text
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const RECIPIENT_LABELS: Record<RecipientKind, { short: string; long: string }> = {
  alias: { short: "别名", long: "别名邮箱" },
  primary: { short: "主邮箱", long: "主邮箱" },
  other: { short: "其他", long: "其他地址" },
};
