import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import type { UsableEmail, VerificationMatch } from "../../../types";
import { copyToClipboard } from "../../../utils/clipboard";
import { mergeCodeBaseline, waitForFreshCode } from "../../../utils/verification";
import { errorMessage } from "../model/errors";
import { newestHistoryMatches } from "../model/messages";

async function copyCode(
  code: string,
  successMessage: string,
  type: "success" | "info" = "success",
): Promise<void> {
  const copied: boolean = await copyToClipboard(code);
  toast[copied ? type : "error"](copied ? successMessage : `验证码 ${code} 复制失败，请手动复制`);
}

/** 获取验证码: 先增量拉取, 等新验证码出现后复制 */
export function useVerificationCode(email: UsableEmail): {
  loadingCode: boolean;
  getCode: () => Promise<void>;
} {
  const [loadingCode, setLoadingCode] = useState(false);
  // 本会话已展示过的验证码, 其余都算新
  const seenCodesRef = useRef<Set<string>>(new Set());
  const generationRef = useRef(0);
  const isTemp: boolean = email.kind === "temp";
  const hasAccount = !!email.email_account_id;

  useEffect(() => {
    return () => {
      generationRef.current += 1;
    };
  }, []);

  const loadMatches = async (): Promise<VerificationMatch[]> => {
    if (isTemp) {
      const codes = await api.tempCodes(email.id);
      return codes.map((item: { code: string }) => ({
        code: item.code,
        link: null,
        recipient_address: email.address,
        certainty: "certain",
        subject: "",
      }));
    }
    if (hasAccount) {
      const sync = await api.fetchEmails(email.id);
      if (sync.error) throw new Error(sync.error);
    }
    const history = await api.verificationHistory(email.id);
    return newestHistoryMatches(history.matches);
  };

  // 基线只读缓存历史: 不能触发实时拉取, 否则刚到的验证码会进基线
  const loadBaseline = async (): Promise<Set<string>> => {
    const baseline: Set<string> = new Set(seenCodesRef.current);
    if (isTemp) return mergeCodeBaseline(baseline, await api.tempCodes(email.id));
    const history = await api.verificationHistory(email.id);
    return mergeCodeBaseline(baseline, history.matches);
  };

  const getCode = async (): Promise<void> => {
    const generation: number = ++generationRef.current;
    setLoadingCode(true);
    try {
      const outcome = await waitForFreshCode({
        fetchMatches: loadMatches,
        baselineCodes: await loadBaseline(),
        isCancelled: () => generationRef.current !== generation,
        onNoFreshCodeYet: async (fallbackCode: string | null) => {
          if (fallbackCode && !isTemp) {
            await copyCode(
              fallbackCode,
              `已复制最近验证码 ${fallbackCode} (可能为旧)，正在等待新邮件...`,
              "info",
            );
            return;
          }
          toast.info(
            fallbackCode
              ? "已找到旧验证码，正在等待新邮件..."
              : "暂未找到验证码，正在等待新邮件...",
          );
        },
      });
      for (const code of outcome.seenCodes) seenCodesRef.current.add(code);
      if (outcome.status === "fresh") {
        await copyCode(
          outcome.code,
          outcome.attempts === 1
            ? `验证码 ${outcome.code} 已复制`
            : `新验证码 ${outcome.code} 已复制`,
        );
      } else if (outcome.status === "timeout") {
        toast.info(
          outcome.fallbackCode
            ? "等待结束：未收到新验证码，此前复制的可能是旧验证码"
            : "等待结束：未收到新邮件，请稍后重试",
        );
      }
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      if (generationRef.current === generation) setLoadingCode(false);
    }
  };

  return { loadingCode, getCode };
}
