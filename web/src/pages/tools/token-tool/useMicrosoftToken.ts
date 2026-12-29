import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import type {
  TokenConfig,
  TokenExchangeResult,
  TokenPrepareResult,
  TokenToolAccount,
} from "../../../types";
import type { SaveTokenTarget } from "./MicrosoftCallbackCard";
import { DEFAULT_CONFIG, errorMessage, normalizeConfig } from "./tokenModel";

/** Token 工具的数据与 Microsoft 授权流程; 放在页面层, 切页签不丢进度 */
export function useMicrosoftToken(onAccountsChanged: () => Promise<unknown>) {
  const [config, setConfig] = useState<TokenConfig>(DEFAULT_CONFIG);
  const [accounts, setAccounts] = useState<TokenToolAccount[]>([]);
  const [prepared, setPrepared] = useState<TokenPrepareResult | null>(null);
  const [tokens, setTokens] = useState<TokenExchangeResult | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [target, setTarget] = useState<SaveTokenTarget>({
    mode: "update",
    accountId: "",
    email: "",
  });
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      const [remoteConfig, remoteAccounts] = await Promise.all([
        api.getTokenToolConfig(),
        api.listTokenToolAccounts(),
      ]);
      setConfig(normalizeConfig(remoteConfig));
      setAccounts(remoteAccounts);
    } catch (err: unknown) {
      toast.error(errorMessage(err, "加载失败"));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (key: string, task: () => Promise<void>): Promise<void> => {
    setBusy(key);
    try {
      await task();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const saveConfig = (): Promise<void> =>
    run("config", async () => {
      setConfig(normalizeConfig(await api.saveTokenToolConfig(config)));
      toast.success("配置已保存");
    });

  const prepare = (): Promise<void> =>
    run("prepare", async () => {
      setPrepared(await api.prepareTokenTool(config));
      toast.success("授权链接已生成，请复制后打开");
    });

  const exchange = (): Promise<void> =>
    run("exchange", async () => {
      setTokens(await api.exchangeTokenTool({ callback_url: callbackUrl }));
      toast.success("refresh_token 已获取");
    });

  const saveToken = (): Promise<void> =>
    run("save", async () => {
      if (!tokens) return;
      const creating = target.mode === "create";
      await api.saveTokenTool({
        mode: target.mode,
        account_id: creating ? null : Number(target.accountId),
        email: creating ? target.email : undefined,
        client_id: tokens.client_id,
        refresh_token: tokens.refresh_token,
      });
      await Promise.all([onAccountsChanged(), reload()]);
      toast.success(creating ? "Outlook 账号已创建" : "Token 已保存到账号");
    });

  const resetFlow = (): void => {
    setPrepared(null);
    setTokens(null);
  };

  return {
    config,
    setConfig,
    accounts,
    prepared,
    tokens,
    callbackUrl,
    setCallbackUrl,
    target,
    setTarget,
    busy,
    reload,
    saveConfig,
    prepare,
    exchange,
    saveToken,
    resetFlow,
  };
}
