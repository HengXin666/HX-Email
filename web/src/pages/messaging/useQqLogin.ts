import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import type { MessagingInstance, MessagingLoginProbe } from "../../types";
import { errorText } from "./error_text";

export interface QqConfigDraft {
  webui_url: string;
  api_base_url: string;
  proxy_url: string;
  sign_url: string;
  engine_mirror: string;
}

const EMPTY_DRAFT: QqConfigDraft = {
  webui_url: "",
  api_base_url: "",
  proxy_url: "",
  sign_url: "",
  engine_mirror: "",
};

export const isEmbedded = (instance: MessagingInstance): boolean =>
  instance.config.embedded_engine === "true";

/**
 * 扫码登录对话框: 探测 NapCat, 内置引擎启停, 二维码 (轮询在 QrPanel), 高级配置, 登录确认
 * .agents/notes/implemented/architecture/2026-12-29-web-messaging-pages-hx-ui.md
 */
export function useQqLogin(onChanged: () => Promise<void>, onLoggedIn: (id: number) => void) {
  const [instance, setInstance] = useState<MessagingInstance | null>(null);
  const [probe, setProbe] = useState<MessagingLoginProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const [draft, setDraft] = useState<QqConfigDraft>(EMPTY_DRAFT);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const runProbe = useCallback(async (target: MessagingInstance) => {
    setProbing(true);
    setProbe(null);
    try {
      const result = await api.probeLogin(target.id);
      setProbe(result);
      setDraft((current) => ({
        ...current,
        webui_url: result.webui_url,
        api_base_url: result.api_base_url,
        proxy_url: target.config.proxy_url ?? "",
        engine_mirror: target.config.engine_mirror ?? "",
      }));
    } catch (error: unknown) {
      toast.error(errorText(error, "检测 NapCat 失败"));
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    if (instance !== null) void runProbe(instance);
  }, [instance, runProbe]);

  const refreshQr = useCallback(async (target: MessagingInstance) => {
    try {
      const blob = await api.qrBlob(target.id);
      setQrUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return URL.createObjectURL(blob);
      });
    } catch {
      // 二维码尚未就绪时保留上一帧
    }
  }, []);

  const qrTarget =
    instance !== null && isEmbedded(instance) && probe?.api_reachable ? instance : null;

  useEffect(() => {
    if (qrTarget === null) return undefined;
    void refreshQr(qrTarget);
    return () =>
      setQrUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return null;
      });
  }, [qrTarget, refreshQr]);

  const pollQr = useCallback(() => {
    if (qrTarget !== null) void refreshQr(qrTarget);
  }, [qrTarget, refreshQr]);

  const close = useCallback(() => setInstance(null), []);

  const step = useCallback(async (key: string, action: () => Promise<void>, fail: string) => {
    setBusy(key);
    try {
      await action();
    } catch (error: unknown) {
      toast.error(errorText(error, fail));
    } finally {
      setBusy(null);
    }
  }, []);

  const refreshQrNow = async () => {
    if (instance === null) return;
    try {
      await api.engineRefreshQr(instance.id);
      await refreshQr(instance);
      toast.success("二维码已刷新");
    } catch (error: unknown) {
      toast.error(errorText(error, "刷新二维码失败"));
    }
  };

  const startEngine = async () => {
    if (instance === null) return;
    await step(
      "engine-start",
      async () => {
        const result = await api.engineStart(instance.id);
        setInstance(result.instance);
        toast.success("内置引擎已启动，正在获取二维码");
        await onChanged();
      },
      "启动内置引擎失败",
    );
  };

  const stopEngine = async () => {
    if (instance === null) return;
    await step(
      "engine-stop",
      async () => {
        await api.engineStop(instance.id);
        toast.success("内置引擎已彻底关闭（容器已停止，不再占用内存）");
        setInstance(null);
        await onChanged();
      },
      "关闭内置引擎失败",
    );
  };

  const saveConfig = async () => {
    if (instance === null) return;
    await step(
      "save-config",
      async () => {
        const updated = await api.updateConfig(instance.id, {
          webui_url: draft.webui_url.trim(),
          api_base_url: draft.api_base_url.trim(),
          proxy_url: draft.proxy_url.trim(),
          sign_url: draft.sign_url.trim(),
          engine_mirror: draft.engine_mirror.trim(),
        });
        setInstance(updated);
        setShowAdvanced(false);
        toast.success("配置已保存，正在重新检测");
        await onChanged();
      },
      "保存配置失败",
    );
  };

  const confirmLogin = async () => {
    if (instance === null) return;
    await step(
      "login-status",
      async () => {
        const state = await api.getLoginStatus(instance.id);
        if (!state.logged_in) {
          toast.error(state.message || "尚未登录，请先扫码");
          return;
        }
        toast.success(`登录成功：${state.account_name || state.account_id}`);
        setInstance(null);
        await onChanged();
        onLoggedIn(instance.id);
      },
      "查询登录状态失败",
    );
  };

  return {
    instance,
    open: setInstance,
    close,
    probe,
    probing,
    reprobe: () => instance !== null && void runProbe(instance),
    draft,
    setDraft,
    showAdvanced,
    toggleAdvanced: () => setShowAdvanced((value) => !value),
    qrUrl,
    pollQr,
    busy,
    refreshQrNow,
    startEngine,
    stopEngine,
    saveConfig,
    confirmLogin,
  };
}
