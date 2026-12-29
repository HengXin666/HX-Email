import type {
  EmailAccount,
  EmailMessagesPage,
  ImportJobSnapshot,
  PaginatedEmails,
  SendDebugEmailRequest,
  SendDebugEmailResult,
  StoredEmailMessage,
  UsableEmail,
  VerificationReading,
} from "../../types";
import { request, requestText } from "../core";

const ACCOUNTS_PAGE = 1000;
const USABLE_EMAILS_PAGE = 1000;

/**
 * 首页拿到总数后, 其余页并行拉.
 * .agents/notes/implemented/architecture/2026-12-29-account-list-brief-view.md
 */
async function fetchAllPages<T>(
  pageSize: number,
  load: (index: number) => Promise<{ items: T[]; total: number }>,
): Promise<T[]> {
  const first = await load(0);
  const pages = Math.ceil(first.total / pageSize);
  if (first.items.length < pageSize || pages <= 1) return first.items;
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, (_, i) => load(i + 1).then((p) => p.items)),
  );
  return first.items.concat(...rest);
}

// brief 行的别名只有地址级字段, 也不带 primary_usable_email
function fromBriefAccount(account: EmailAccount): EmailAccount {
  const usableEmails: UsableEmail[] = account.usable_emails.map((u) => ({
    ...u,
    email_account_id: account.id,
  }));
  return {
    ...account,
    usable_emails: usableEmails,
    primary_usable_email: usableEmails.find((u) => u.kind === "primary"),
  };
}

export const emailsApi = {
  // Usable Emails
  listUsableEmails: (sortOrder?: "asc" | "desc"): Promise<UsableEmail[]> => {
    const sort = sortOrder ? `&sort_by=created_at&sort_order=${encodeURIComponent(sortOrder)}` : "";
    return fetchAllPages(USABLE_EMAILS_PAGE, async (index) => {
      const r = await request<{ usable_emails: UsableEmail[]; total?: number }>(
        `/usable-emails?limit=${USABLE_EMAILS_PAGE}&offset=${index * USABLE_EMAILS_PAGE}${sort}`,
      );
      return { items: r.usable_emails, total: r.total ?? r.usable_emails.length };
    });
  },

  getUsableEmail: (id: number) => request<UsableEmail>(`/usable-emails/${id}`),

  createUsableEmail: (address: string, label = "") =>
    request<UsableEmail>("/usable-emails", {
      method: "POST",
      body: JSON.stringify({ address, label }),
    }),

  organizeUsableEmail: (
    id: number,
    data: { label?: string | null; group_id?: number | null; tag_ids?: number[] },
  ) =>
    request<UsableEmail>(`/usable-emails/${id}/organize`, {
      method: "PUT",
      body: JSON.stringify(data),
    }),

  deactivateUsableEmail: (id: number) =>
    request<UsableEmail>(`/usable-emails/${id}/deactivate`, { method: "POST" }),

  deleteUsableEmail: (id: number) =>
    request<{ success: boolean; message: string }>(`/usable-emails/${id}`, { method: "DELETE" }),

  toggleEmailNotify: (id: number, enabled: boolean) =>
    request<{ id: number; notify_enabled: boolean }>(`/usable-emails/${id}/notify`, {
      method: "PUT",
      body: JSON.stringify({ enabled }),
    }),

  activateUsableEmail: (id: number) =>
    request<{ usable_email: UsableEmail }>(`/usable-emails/${id}/activate`, { method: "POST" }),

  // Verification
  readVerification: (id: number) =>
    request<VerificationReading>(`/usable-emails/${id}/verification/read`, { method: "POST" }),

  verificationHistory: (id: number, signal?: AbortSignal) =>
    request<VerificationReading>(`/usable-emails/${id}/verification/history`, { signal }),

  verificationState: (id: number) =>
    request<{
      last_extracted_at: string | null;
      seen_codes: string[];
      message_count: number;
    }>(`/usable-emails/${id}/verification/state`),

  // Workbench
  workbenchEmails: (params: Record<string, string | number | undefined> = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => v !== undefined && qs.append(k, String(v)));
    return request<PaginatedEmails>(`/workbench/usable-emails?${qs.toString()}`);
  },

  // Messages
  getMessagesPage: (emailId: number, limit = 30, offset = 0, signal?: AbortSignal) =>
    request<EmailMessagesPage>(
      `/usable-emails/${emailId}/messages?limit=${limit}&offset=${offset}`,
      { signal },
    ),

  getMessages: (emailId: number, limit = 100, offset = 0) =>
    request<{ messages: StoredEmailMessage[]; total: number }>(
      `/usable-emails/${emailId}/messages?limit=${limit}&offset=${offset}`,
    ).then((r) => r.messages),

  fetchEmails: (emailId: number) =>
    request<{
      account_id: number;
      email: string;
      messages_stored: number;
      codes_found: number;
      error: string;
    }>(`/usable-emails/${emailId}/fetch-emails`, { method: "POST" }),

  sendDebugEmail: (emailId: number, data: SendDebugEmailRequest) =>
    request<SendDebugEmailResult>(`/usable-emails/${emailId}/send-debug-email`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  // Email Accounts
  /** 列表走 view=brief: 不含凭证, 凭证与连接参数用 getEmailAccount 取. */
  listEmailAccounts: (
    params: { min_age_days?: number; max_age_days?: number } = {},
  ): Promise<EmailAccount[]> => {
    const qs = new URLSearchParams({ view: "brief", page_size: String(ACCOUNTS_PAGE) });
    if (params.min_age_days != null) qs.append("min_age_days", String(params.min_age_days));
    if (params.max_age_days != null) qs.append("max_age_days", String(params.max_age_days));
    return fetchAllPages(ACCOUNTS_PAGE, async (index) => {
      const r = await request<{
        accounts: EmailAccount[];
        pagination: { total_count: number };
      }>(`/email-accounts?${qs.toString()}&page=${index + 1}`);
      return { items: r.accounts.map(fromBriefAccount), total: r.pagination.total_count };
    });
  },

  createEmailAccount: (data: {
    provider: string;
    primary_address: string;
    display_name: string;
    alias_addresses?: string[];
  }) => request<EmailAccount>("/email-accounts", { method: "POST", body: JSON.stringify(data) }),

  addAlias: (accountId: number, address: string, label?: string) =>
    request<UsableEmail>(`/email-accounts/${accountId}/aliases`, {
      method: "POST",
      body: JSON.stringify({ address, label }),
    }),

  getEmailAccount: (id: number) => request<EmailAccount>(`/email-accounts/${id}`),

  deactivateEmailAccount: (id: number) =>
    request<EmailAccount>(`/email-accounts/${id}/deactivate`, { method: "POST" }),

  deleteEmailAccount: (id: number) =>
    request<{ success: boolean }>(`/email-accounts/${id}`, { method: "DELETE" }),

  updateEmailAccount: (
    id: number,
    data: {
      email?: string | null;
      password?: string | null;
      client_id?: string | null;
      refresh_token?: string | null;
      group_id?: number | null;
      remark?: string | null;
      status?: string | null;
      provider?: string | null;
      imap_host?: string | null;
      imap_port?: number | null;
    },
  ) =>
    request<EmailAccount>(`/email-accounts/${id}`, { method: "PUT", body: JSON.stringify(data) }),

  /** 异步导入: 立即返回 job, 前端轮询 getImportJob 拿进度和结果. */
  startEmailImport: (
    text: string,
    options?: {
      duplicate_strategy?: string;
      provider?: string;
      group_id?: number | null;
      add_to_pool?: boolean;
      custom_imap_host?: string;
      custom_imap_port?: number;
    },
  ) =>
    request<ImportJobSnapshot>("/email-accounts/import", {
      method: "POST",
      body: JSON.stringify({
        text,
        duplicate_strategy: options?.duplicate_strategy ?? "skip",
        provider: options?.provider ?? "outlook",
        group_id: options?.group_id ?? null,
        add_to_pool: options?.add_to_pool ?? false,
        custom_imap_host: options?.custom_imap_host ?? "",
        custom_imap_port: options?.custom_imap_port ?? 993,
      }),
    }),

  getImportJob: (jobId: string) =>
    request<ImportJobSnapshot>(`/email-accounts/import/${encodeURIComponent(jobId)}`),

  listProviders: () =>
    request<{
      success: boolean;
      providers: Array<{ key: string; label: string; imap_host: string; imap_port: number }>;
    }>("/email-accounts/providers").then((r) => r.providers),

  exportEmailAccountsText: () => requestText("/email-accounts/export-text"),
};
