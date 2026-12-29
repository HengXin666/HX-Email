import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import type {
  EmailAccount,
  EmailMessagesPage,
  PlatformBinding,
  UsableEmail,
  VerificationMatch,
} from "../../../types";
import { parseDateTime } from "../../../utils/time";
import { AUTO_FETCH_STALE_MS, MESSAGE_PAGE_SIZE } from "../constants";
import { formatElapsed } from "../model/emails";
import { errorMessage } from "../model/errors";
import {
  type DetailMessage,
  mapCodeItems,
  mapLinkItems,
  mapStoredMessages,
  type VerificationCodeItem,
  type VerificationLinkItem,
} from "../model/messages";

/** 上次拉信已超过 AUTO_FETCH_STALE_MS (或从未拉过) 才在选中时自动拉 */
function shouldAutoFetch(account: EmailAccount | undefined): boolean {
  const last: Date | null = parseDateTime(account?.last_fetch_at || "");
  return !last || Date.now() - last.getTime() > AUTO_FETCH_STALE_MS;
}

/**
 * 详情数据: 先读缓存, 缓存过旧时再自动 IMAP 拉取一次。
 * 每次切换邮箱只在选中 effect 里换代 (generation), 异步结果代数不符即丢弃,
 * 所以 A→B 快速切换时 A 的结果不会覆盖 B, B 的 loading 也一定会被复位; 换代时同时中止在途读请求。
 * .agents/notes/implemented/architecture/2026-12-29-accounts-page-feature-folder.md
 */
export function useEmailDetail(email: UsableEmail | null, account: EmailAccount | undefined) {
  const [messages, setMessages] = useState<DetailMessage[]>([]);
  const [messageTotal, setMessageTotal] = useState(0);
  const [codes, setCodes] = useState<VerificationCodeItem[]>([]);
  const [links, setLinks] = useState<VerificationLinkItem[]>([]);
  const [bindings, setBindings] = useState<PlatformBinding[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [elapsed, setElapsed] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchResult, setFetchResult] = useState<string | null>(null);
  const generationRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  // email / account 每次 context 刷新都是新对象, 异步回调读最新值而不重跑选中 effect
  const emailRef = useRef(email);
  const accountRef = useRef(account);
  emailRef.current = email;
  accountRef.current = account;
  const emailId: number | null = email?.id ?? null;
  const hasIMAP = !!email?.email_account_id;

  const loadData = useCallback(async (showSpinner = true): Promise<void> => {
    const current: UsableEmail | null = emailRef.current;
    if (!current) return;
    const generation: number = generationRef.current;
    const stale = (): boolean => generationRef.current !== generation;
    const signal: AbortSignal | undefined = abortRef.current?.signal;
    const usableEmails: UsableEmail[] = accountRef.current?.usable_emails ?? [];
    if (showSpinner) setLoading(true);
    else setSyncing(true);
    try {
      if (current.kind === "temp") {
        const [m, c, l] = await Promise.all([
          api.tempMessages(current.id, signal),
          api.tempCodes(current.id, signal),
          api.tempLinks(current.id, signal),
        ]);
        if (stale()) return;
        setMessages(m);
        setMessageTotal(m.length);
        setCodes(c);
        setLinks(l);
      } else if (current.email_account_id) {
        const [page, verify] = await Promise.all([
          api
            .getMessagesPage(current.id, MESSAGE_PAGE_SIZE, 0, signal)
            .catch((): EmailMessagesPage => ({ messages: [], total: 0 })),
          api
            .verificationHistory(current.id, signal)
            .catch(() => ({ matches: [] as VerificationMatch[] })),
        ]);
        if (stale()) return;
        setMessages(mapStoredMessages(page.messages, usableEmails));
        setMessageTotal(page.total);
        setCodes(mapCodeItems(verify.matches));
        setLinks(mapLinkItems(verify.matches));
      }
      const b: PlatformBinding[] = await api.listBindings(current.id, signal);
      if (stale()) return;
      setBindings(b);
      setLastRefreshed(new Date());
    } catch (err: unknown) {
      if (stale()) return;
      console.error(err);
      toast.error(errorMessage(err, "加载失败"));
    } finally {
      if (!stale()) {
        if (showSpinner) setLoading(false);
        else setSyncing(false);
      }
    }
  }, []);

  // auto: 选中时的自动拉取, 失败只写在头部不弹 toast
  const fetchNow = useCallback(
    async (auto = false): Promise<void> => {
      const current: UsableEmail | null = emailRef.current;
      if (!current?.email_account_id) return;
      const generation: number = generationRef.current;
      const stale = (): boolean => generationRef.current !== generation;
      setFetching(true);
      setFetchResult(null);
      setSyncing(true);
      try {
        const res = await api.fetchEmails(current.id);
        if (stale()) return;
        if (res.error) {
          if (!auto) toast.error(`拉取失败: ${res.error}`);
          setFetchResult(`失败: ${res.error}`);
        } else if (res.messages_stored === 0) {
          setFetchResult("已是最新");
        } else {
          const summary = `${res.messages_stored} 封新邮件, ${res.codes_found} 个验证码`;
          toast.success(`拉取完成: ${summary}`);
          setFetchResult(summary);
          await loadData(false);
        }
      } catch (err: unknown) {
        if (stale()) return;
        if (!auto) toast.error(`网络错误: ${errorMessage(err)}`);
        setFetchResult(`失败: ${errorMessage(err)}`);
      } finally {
        if (!stale()) {
          setFetching(false);
          setSyncing(false);
        }
      }
    },
    [loadData],
  );

  const loadMore = async (): Promise<void> => {
    if (!email || !hasIMAP || loadingMore) return;
    const generation: number = generationRef.current;
    setLoadingMore(true);
    try {
      const page = await api.getMessagesPage(
        email.id,
        MESSAGE_PAGE_SIZE,
        messages.length,
        abortRef.current?.signal,
      );
      if (generationRef.current !== generation) return;
      setMessages((list: DetailMessage[]) => [
        ...list,
        ...mapStoredMessages(page.messages, account?.usable_emails ?? []),
      ]);
      setMessageTotal(page.total);
    } catch (err: unknown) {
      if (generationRef.current !== generation) return;
      toast.error(errorMessage(err, "加载更多邮件失败"));
    } finally {
      if (generationRef.current === generation) setLoadingMore(false);
    }
  };

  useEffect(() => {
    generationRef.current += 1;
    const controller = new AbortController();
    abortRef.current = controller;
    setMessages([]);
    setMessageTotal(0);
    setCodes([]);
    setLinks([]);
    setBindings([]);
    setFetchResult(null);
    setLastRefreshed(null);
    setLoading(false);
    setLoadingMore(false);
    setSyncing(false);
    setFetching(false);
    if (emailId === null) return () => controller.abort();
    void loadData(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (hasIMAP && shouldAutoFetch(accountRef.current)) {
      timer = setTimeout(() => void fetchNow(true), 300);
    }
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [emailId, hasIMAP, loadData, fetchNow]);

  useEffect(() => {
    if (!lastRefreshed) {
      setElapsed("");
      return;
    }
    const update = (): void => setElapsed(formatElapsed(lastRefreshed));
    update();
    const timer = setInterval(update, 10000);
    return () => clearInterval(timer);
  }, [lastRefreshed]);

  return {
    messages,
    messageTotal,
    codes,
    links,
    bindings,
    loading,
    loadingMore,
    syncing,
    elapsed,
    fetching,
    fetchResult,
    hasIMAP,
    loadData,
    loadMore,
    fetchNow,
  };
}
