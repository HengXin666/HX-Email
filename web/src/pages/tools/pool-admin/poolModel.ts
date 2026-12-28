import type { PoolAdminAccount } from "../../../types";

export type Tone = "success" | "warning" | "destructive" | "info" | "muted";

export const POOL_STATUS: Record<string, { label: string; tone: Tone }> = {
  available: { label: "可用", tone: "success" },
  claimed: { label: "已领取", tone: "info" },
  completed: { label: "已完成", tone: "info" },
  cooling: { label: "冷却中", tone: "warning" },
  frozen: { label: "已冻结", tone: "warning" },
  retired: { label: "已退役", tone: "muted" },
};

export const POOL_STATUS_OPTIONS = Object.entries(POOL_STATUS).map(([value, item]) => ({
  value,
  label: item.label,
}));

export const PROVIDER_OPTIONS = [
  { value: "gmail", label: "Gmail" },
  { value: "outlook", label: "Outlook" },
  { value: "yahoo", label: "Yahoo" },
  { value: "icloud", label: "iCloud" },
  { value: "other", label: "其他" },
];

const STATUS_ACTIONS: Record<string, string[]> = {
  "": ["add_to_pool"],
  available: ["claim", "freeze", "retire", "remove_from_pool"],
  claimed: ["release", "complete", "freeze"],
  completed: ["cooldown", "freeze"],
  cooling: ["release", "freeze", "retire"],
  frozen: ["unfreeze"],
  retired: ["add_to_pool"],
};

const ACTION_LABELS: Record<string, string> = {
  claim: "领取",
  release: "释放",
  complete: "完成",
  freeze: "冻结",
  unfreeze: "解冻",
  cooldown: "冷却",
  retire: "退役",
  add_to_pool: "加入号池",
  remove_from_pool: "移出号池",
};

export const DANGER_ACTIONS = new Set(["freeze", "retire", "remove_from_pool"]);

export function getAccountActions(account: PoolAdminAccount): string[] {
  if (account.entry_id <= 0) return STATUS_ACTIONS[""] ?? [];
  return STATUS_ACTIONS[account.pool_status] ?? [];
}

export function getActionLabel(account: PoolAdminAccount, action: string): string {
  if (action === "release" && account.pool_status === "cooling") return "恢复可用";
  if (action === "add_to_pool" && account.pool_status === "retired") return "恢复入池";
  return ACTION_LABELS[action] ?? action;
}

/** add_to_pool 作用在可用邮箱, 其余作用在号池条目 */
export function getActionTargetId(account: PoolAdminAccount, action: string): number | null {
  if (action === "add_to_pool") return account.usable_email_id || account.id;
  return account.entry_id > 0 ? account.entry_id : null;
}
