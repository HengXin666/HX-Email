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
import { MESSAGE_PAGE_SIZE } from "../constants";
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

/** 详情数据: 先读缓存, 再自动 IMAP 拉取一次 */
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
  // 快速切换邮箱时丢弃过期结果
  const activeLoadIdRef = useRef<number | null>(null);
  const fetchTriggeredRef = useRef<number | null>(null);
  const hasIMAP = !!email?.email_account_id;
  const usableEmails: UsableEmail[] = account?.usable_emails ?? [];

  const loadData = useCallback(
    async (showSpinner = true) => {
      if (!email) return;
      const emailId: number = email.id;
      activeLoadIdRef.current = emailId;
      if (showSpinner) setLoading(true);
      else setSyncing(true);
      try {
        if (email.kind === "temp") {
          const [m, c, l] = await Promise.all([
            api.tempMessages(emailId),
            api.tempCodes(emailId),
            api.tempLinks(emailId),
          ]);
          if (activeLoadIdRef.current !== emailId) return;
          setMessages(m);
          setMessageTotal(m.length);
          setCodes(c);
          setLinks(l);
        } else if (hasIMAP) {
          const [page, verify] = await Promise.all([
            api
              .getMessagesPage(emailId, MESSAGE_PAGE_SIZE, 0)
              .catch((): EmailMessagesPage => ({ messages: [], total: 0 })),
            api.verificationHistory(emailId).catch(() => ({ matches: [] as VerificationMatch[] })),
          ]);
          if (activeLoadIdRef.current !== emailId) return;
          setMessages(mapStoredMessages(page.messages, usableEmails));
          setMessageTotal(page.total);
          setCodes(mapCodeItems(verify.matches));
          setLinks(mapLinkItems(verify.matches));
        } else {
          if (activeLoadIdRef.current !== emailId) return;
          setMessages([]);
          setMessageTotal(0);
          setCodes([]);
          setLinks([]);
        }
        const b: PlatformBinding[] = await api.listBindings(emailId);
        if (activeLoadIdRef.current !== emailId) return;
        setBindings(b);
        setLastRefreshed(new Date());
      } catch (err: unknown) {
        if (activeLoadIdRef.current !== emailId) return;
        console.error(err);
        toast.error(errorMessage(err, "加载失败"));
      } finally {
        if (activeLoadIdRef.current === emailId) {
          setLoading(false);
          setSyncing(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [email, hasIMAP],
  );

  const loadMore = async (): Promise<void> => {
    if (!email || !hasIMAP || loadingMore) return;
    const emailId: number = email.id;
    setLoadingMore(true);
    try {
      const page = await api.getMessagesPage(emailId, MESSAGE_PAGE_SIZE, messages.length);
      if (activeLoadIdRef.current !== emailId) return;
      setMessages((current: DetailMessage[]) => [
        ...current,
        ...mapStoredMessages(page.messages, usableEmails),
      ]);
      setMessageTotal(page.total);
    } catch (err: unknown) {
      if (activeLoadIdRef.current !== emailId) return;
      toast.error(errorMessage(err, "加载更多邮件失败"));
    } finally {
      if (activeLoadIdRef.current === emailId) setLoadingMore(false);
    }
  };

  // 手动 IMAP 拉取
  const fetchNow = async (): Promise<void> => {
    if (!email || !hasIMAP) return;
    const emailId: number = email.id;
    activeLoadIdRef.current = emailId;
    setFetching(true);
    setFetchResult(null);
    setSyncing(true);
    try {
      const res = await api.fetchEmails(emailId);
      if (activeLoadIdRef.current !== emailId) return;
      if (res.error) {
        toast.error(`拉取失败: ${res.error}`);
        setFetchResult(`失败: ${res.error}`);
      } else if (res.messages_stored === 0) {
        setFetchResult("已是最新");
      } else {
        const summary = `${res.messages_stored} 封新邮件, ${res.codes_found} 个验证码`;
        toast.success(`拉取完成: ${summary}`);
        setFetchResult(summary);
        setTimeout(() => loadData(false), 300);
      }
    } catch (err: unknown) {
      if (activeLoadIdRef.current !== emailId) return;
      toast.error(`网络错误: ${errorMessage(err)}`);
      setFetchResult(`失败: ${errorMessage(err)}`);
    } finally {
      if (activeLoadIdRef.current === emailId) {
        setFetching(false);
        setSyncing(false);
      }
    }
  };

  useEffect(() => {
    if (!email) return;
    setMessages([]);
    setMessageTotal(0);
    setCodes([]);
    setLinks([]);
    setBindings([]);
    setFetchResult(null);
    loadData(true);
    if (hasIMAP && fetchTriggeredRef.current !== email.id) {
      fetchTriggeredRef.current = email.id;
      setTimeout(() => fetchNow(), 300);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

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
