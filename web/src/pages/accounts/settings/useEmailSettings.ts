import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import type { EmailAccount, Tag, UsableEmail } from "../../../types";
import { getPoolEmailIdSet } from "../model/emails";
import { errorMessage } from "../model/errors";

export interface SettingsForm {
  primaryAddress: string;
  label: string;
  groupId: number | "";
  tagIds: number[];
  remark: string;
  password: string;
  clientId: string;
  refreshToken: string;
  status: string;
  inPool: boolean;
  notify: boolean;
}

function initialForm(email: UsableEmail | undefined): SettingsForm {
  return {
    primaryAddress: email?.address ?? "",
    label: email?.label || "",
    groupId: email?.group?.id || "",
    tagIds: email?.tags?.map((t: Tag) => t.id) || [],
    remark: "",
    password: "",
    clientId: "",
    refreshToken: "",
    status: "active",
    inPool: false,
    notify: email?.notify_enabled !== false,
  };
}

/** 账号详情 (凭证, 备注) 与邮箱池状态按邮箱单独加载 */
function useSettingsSources(
  email: UsableEmail | undefined,
  patch: (p: Partial<SettingsForm>) => void,
) {
  const [credentialAccount, setCredentialAccount] = useState<EmailAccount | null>(null);
  const [initialInPool, setInitialInPool] = useState(false);
  const [poolLoaded, setPoolLoaded] = useState(false);
  const accountId: number | null = email?.email_account_id ?? null;
  const emailId: number | null = email?.id ?? null;

  useEffect(() => {
    setCredentialAccount(null);
    if (accountId === null) return;
    let cancelled = false;
    api
      .getEmailAccount(accountId)
      .then((acc: EmailAccount) => {
        if (cancelled) return;
        setCredentialAccount(acc);
        patch({
          primaryAddress: acc.primary_address,
          password: acc.imap_password || "",
          clientId: acc.client_id || "",
          refreshToken: "",
          status: acc.status || "active",
          remark: acc.remark || "",
        });
      })
      .catch(() => {
        if (!cancelled) setCredentialAccount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [accountId, patch]);

  useEffect(() => {
    if (emailId === null) return;
    let cancelled = false;
    setPoolLoaded(false);
    setInitialInPool(false);
    api
      .listPoolEntries()
      .then((entries) => {
        if (cancelled) return;
        const inPool: boolean = getPoolEmailIdSet(entries).has(emailId);
        patch({ inPool });
        setInitialInPool(inPool);
      })
      .catch(() => {
        if (!cancelled) patch({ inPool: false });
      })
      .finally(() => {
        if (!cancelled) setPoolLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [emailId, patch]);

  return { credentialAccount, setCredentialAccount, initialInPool, setInitialInPool, poolLoaded };
}

/** 挂在对话框内容里: 每次打开都是新状态 */
export function useEmailSettings(
  emailId: number,
  onClose: () => void,
  onPoolChanged?: () => void | Promise<void>,
) {
  const { emails, accounts, tags, organizeEmail, refreshAccounts, refreshEmails } = useApp();
  const email: UsableEmail | undefined = emails.find((e: UsableEmail) => e.id === emailId);
  const listAccount: EmailAccount | undefined = accounts.find(
    (a: EmailAccount) => a.id === email?.email_account_id,
  );
  const [form, setForm] = useState<SettingsForm>(() => initialForm(email));
  const [createdTags, setCreatedTags] = useState<Tag[]>([]);
  const [saving, setSaving] = useState(false);
  const patch = useCallback(
    (p: Partial<SettingsForm>) => setForm((f: SettingsForm) => ({ ...f, ...p })),
    [],
  );
  const sources = useSettingsSources(email, patch);
  const account: EmailAccount | undefined = sources.credentialAccount ?? listAccount;

  const availableTags = useMemo(() => {
    const existing: Set<number> = new Set(tags.map((t: Tag) => t.id));
    return [...tags, ...createdTags.filter((t: Tag) => !existing.has(t.id))];
  }, [createdTags, tags]);

  const save = async (): Promise<void> => {
    if (!email) return;
    const address: string = form.primaryAddress.trim().toLowerCase();
    if (email.kind === "primary" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      toast.error("请输入有效的邮箱地址");
      return;
    }
    setSaving(true);
    try {
      await organizeEmail(email.id, {
        label: form.label,
        group_id: form.groupId || null,
        tag_ids: form.tagIds,
      });
      const accountId: number | null = email.email_account_id ?? null;
      if (accountId !== null) {
        await api.updateEmailAccount(accountId, {
          email: email.kind === "primary" ? address : undefined,
          password: form.password || null,
          client_id: form.clientId || null,
          refresh_token: form.refreshToken || null,
          group_id: form.groupId || null,
          status: form.status,
          remark: form.remark || null,
        });
        if (form.inPool !== sources.initialInPool) {
          await (form.inPool ? api.addPoolEntry(email.id) : api.removePoolEntry(email.id));
          await onPoolChanged?.();
          sources.setInitialInPool(form.inPool);
        }
      }
      toast.success("已保存");
      refreshAccounts();
      refreshEmails();
      onClose();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const addTag = (tag: Tag): void => {
    setCreatedTags((current: Tag[]) =>
      current.some((t: Tag) => t.id === tag.id) ? current : [...current, tag],
    );
    setForm((f: SettingsForm) =>
      f.tagIds.includes(tag.id) ? f : { ...f, tagIds: [...f.tagIds, tag.id] },
    );
  };

  const toggleNotify = async (value: boolean): Promise<void> => {
    if (!email) return;
    patch({ notify: value });
    try {
      await api.toggleEmailNotify(email.id, value);
      await refreshEmails();
      toast.success(value ? "该邮箱的通知与转发已开启" : "该邮箱的通知与转发已暂停");
    } catch (err: unknown) {
      patch({ notify: !value });
      toast.error(errorMessage(err));
    }
  };

  const onGoogleAuthorized = async (): Promise<void> => {
    if (!email?.email_account_id) return;
    const refreshed: EmailAccount = await api.getEmailAccount(email.email_account_id);
    sources.setCredentialAccount(refreshed);
    patch({
      password: refreshed.imap_password || "",
      clientId: refreshed.client_id || "",
      refreshToken: "",
    });
    await Promise.all([refreshAccounts(), refreshEmails()]);
  };

  return {
    email,
    account,
    form,
    patch,
    saving,
    save,
    availableTags,
    addTag,
    toggleNotify,
    onGoogleAuthorized,
    poolLoaded: sources.poolLoaded,
  };
}

export type EmailSettingsState = ReturnType<typeof useEmailSettings>;
