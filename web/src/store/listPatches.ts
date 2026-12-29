import type { EmailAccount, Group, UsableEmail } from "../types";

/** 与 GET /usable-emails 默认排序一致: 启用在前, 同组内按 id 升序. */
function emailRank(e: UsableEmail): number {
  return e.status === "active" ? 0 : 1;
}

export function upsertEmails(list: UsableEmail[], incoming: UsableEmail[]): UsableEmail[] {
  if (incoming.length === 0) return list;
  const byId = new Map(incoming.map((e) => [e.id, e]));
  const merged = list.map((e) => {
    const next = byId.get(e.id);
    if (!next) return e;
    byId.delete(e.id);
    return { ...e, ...next };
  });
  for (const e of byId.values()) {
    const at = merged.findIndex((x) => emailRank(x) > emailRank(e));
    if (at < 0) merged.push(e);
    else merged.splice(at, 0, e);
  }
  return merged;
}

/** 分组改名/改色后, 邮件条目里内嵌的 group 跟着变. */
export function patchEmailGroups(list: UsableEmail[], group: Group): UsableEmail[] {
  let changed = false;
  const next = list.map((e) => {
    if (e.group?.id !== group.id) return e;
    changed = true;
    return { ...e, group: { ...e.group, ...group } };
  });
  return changed ? next : list;
}

// 列表只放 brief 字段, 不在全局状态里留凭证
export function toListAccount(account: EmailAccount): EmailAccount {
  const {
    imap_password: _password,
    refresh_token: _refreshToken,
    client_id: _clientId,
    username: _username,
    imap_host: _host,
    imap_port: _port,
    ...rest
  } = account;
  const usableEmails = account.usable_emails.map((u) => ({ ...u, email_account_id: account.id }));
  return {
    ...rest,
    usable_emails: usableEmails,
    primary_usable_email: usableEmails.find((u) => u.kind === "primary"),
  };
}

export function upsertAccount(list: EmailAccount[], account: EmailAccount): EmailAccount[] {
  const at = list.findIndex((a) => a.id === account.id);
  if (at < 0) return [...list, account];
  const next = list.slice();
  next[at] = account;
  return next;
}

export function appendAlias(
  list: EmailAccount[],
  accountId: number,
  alias: UsableEmail,
): EmailAccount[] {
  return list.map((a) =>
    a.id === accountId && !a.usable_emails.some((u) => u.id === alias.id)
      ? { ...a, usable_emails: [...a.usable_emails, alias] }
      : a,
  );
}
