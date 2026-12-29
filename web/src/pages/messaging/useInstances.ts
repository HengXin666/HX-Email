import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import type { MessagingInstance, MessagingPluginInfo } from "../../types";
import { errorText } from "./error_text";

/** 插件目录 + 实例列表, 及卡片上的连接 / 断开 / 关引擎 / 删除 */
export function useInstances() {
  const [plugins, setPlugins] = useState<MessagingPluginInfo[]>([]);
  const [instances, setInstances] = useState<MessagingInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pluginList, instanceList] = await Promise.all([api.catalog(), api.listInstances()]);
      setPlugins(pluginList);
      setInstances(instanceList);
    } catch (error: unknown) {
      toast.error(errorText(error, "加载失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, ok: string, fail: string) => {
      setBusy(key);
      try {
        await action();
        toast.success(ok);
        await loadAll();
        return true;
      } catch (error: unknown) {
        toast.error(errorText(error, fail));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [loadAll],
  );

  const addQQ = useCallback(async (): Promise<MessagingInstance | null> => {
    setBusy("add");
    try {
      const instance = await api.createInstance({ kind: "qq", name: "QQ 机器人", config: {} });
      await loadAll();
      toast.success("实例已创建，请扫描二维码登录");
      return instance;
    } catch (error: unknown) {
      toast.error(errorText(error, "添加失败"));
      return null;
    } finally {
      setBusy(null);
    }
  }, [loadAll]);

  const connect = (instance: MessagingInstance) =>
    run(`connect-${instance.id}`, () => api.connect(instance.id), "已连接", "连接失败");

  const disconnect = (instance: MessagingInstance) =>
    run(`disconnect-${instance.id}`, () => api.disconnect(instance.id), "已断开", "断开失败");

  const stopEngine = (instance: MessagingInstance) =>
    run(
      `engine-stop-${instance.id}`,
      () => api.engineStop(instance.id),
      "内置引擎已彻底关闭（容器已停止，不再占用内存）",
      "关闭内置引擎失败",
    );

  const remove = (instance: MessagingInstance) =>
    run(`delete-${instance.id}`, () => api.deleteInstance(instance.id), "已删除", "删除失败");

  return {
    plugins,
    instances,
    loading,
    busy,
    loadAll,
    addQQ,
    connect,
    disconnect,
    stopEngine,
    remove,
  };
}
