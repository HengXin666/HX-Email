import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card } from "@hx/ui/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Empty, EmptyDescription, EmptyMedia } from "@hx/ui/ui/empty";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconBell, IconLink, IconPlus, IconRefresh, IconTrash, IconZap } from "../components/icons";
import { Topbar } from "../components/layout";
import type {
  MessagingConversation,
  MessagingGroup,
  MessagingInstance,
  MessagingLoginProbe,
  MessagingMessage,
  MessagingPluginInfo,
} from "../types";
import { tint } from "../utils/tint";
import { GithubAppConnect } from "./impl/GithubAppConnect";
import { GithubUserConnect } from "./impl/GithubUserConnect";

const STATUS_COLORS: Record<string, string> = {
  stopped: "#6e7681",
  connecting: "#d29922",
  online: "#3fb950",
  error: "#f85149",
};

const STATUS_LABELS: Record<string, string> = {
  stopped: "未连接",
  connecting: "连接中",
  online: "在线",
  error: "错误",
};

function statusColor(status: string): string {
  return STATUS_COLORS[status] ?? "#6e7681";
}

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

/**
 * 消息插件页: 平台目录, GitHub App 与 GitHub 账号 (gh CLI) 两张接入卡片, 实例与会话
 * 决策记录: .agents/notes/implemented/feature/2026-11-09-github-cli-account.md
 */
export const Messaging: React.FC = () => {
  const [plugins, setPlugins] = useState<MessagingPluginInfo[]>([]);
  const [instances, setInstances] = useState<MessagingInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loginInstance, setLoginInstance] = useState<MessagingInstance | null>(null);
  const [probe, setProbe] = useState<MessagingLoginProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const [editWebuiUrl, setEditWebuiUrl] = useState("");
  const [editApiBaseUrl, setEditApiBaseUrl] = useState("");
  const [editProxyUrl, setEditProxyUrl] = useState("");
  const [editSignUrl, setEditSignUrl] = useState("");
  const [editMirror, setEditMirror] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [autoStarted, setAutoStarted] = useState(false);
  const [conversations, setConversations] = useState<MessagingConversation[]>([]);
  const [groups, setGroups] = useState<MessagingGroup[]>([]);
  const [messages, setMessages] = useState<MessagingMessage[]>([]);
  const [activeChat, setActiveChat] = useState<MessagingConversation | null>(null);
  const [sendText, setSendText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pluginList, instanceList] = await Promise.all([api.catalog(), api.listInstances()]);
      setPlugins(pluginList);
      setInstances(instanceList);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runProbe = useCallback(async (instance: MessagingInstance) => {
    setProbing(true);
    setProbe(null);
    try {
      const result = await api.probeLogin(instance.id);
      setProbe(result);
      setEditWebuiUrl(result.webui_url);
      setEditApiBaseUrl(result.api_base_url);
      setEditProxyUrl(instance.config.proxy_url ?? "");
      setEditMirror(instance.config.engine_mirror ?? "");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "检测 NapCat 失败");
    } finally {
      setProbing(false);
    }
  }, []);

  useEffect(() => {
    if (loginInstance !== null) {
      void runProbe(loginInstance);
    }
  }, [loginInstance, runProbe]);

  const refreshQr = useCallback(async (instance: MessagingInstance) => {
    try {
      const blob = await api.qrBlob(instance.id);
      setQrUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return URL.createObjectURL(blob);
      });
    } catch {
      // 二维码尚未就绪时保留上一帧
    }
  }, []);

  const handleRefreshQr = useCallback(async () => {
    if (loginInstance === null) return;
    try {
      await api.engineRefreshQr(loginInstance.id);
      await refreshQr(loginInstance);
      toast.success("二维码已刷新");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "刷新二维码失败");
    }
  }, [loginInstance, refreshQr]);

  useEffect(() => {
    if (loginInstance?.config.embedded_engine === "true" && probe?.api_reachable) {
      void refreshQr(loginInstance);
      const timer = window.setInterval(() => {
        void refreshQr(loginInstance);
      }, 3000);
      return () => {
        window.clearInterval(timer);
        setQrUrl((current) => {
          if (current) URL.revokeObjectURL(current);
          return null;
        });
      };
    }
    return undefined;
  }, [loginInstance, probe?.api_reachable, refreshQr]);

  const handleEngineStart = useCallback(async () => {
    if (loginInstance === null) return;
    setBusy("engine-start");
    try {
      const result = await api.engineStart(loginInstance.id);
      setLoginInstance(result.instance);
      toast.success("内置引擎已启动，正在获取二维码");
      await loadAll();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "启动内置引擎失败");
    } finally {
      setBusy(null);
    }
  }, [loadAll, loginInstance]);

  const handleEngineStopCard = useCallback(
    async (instance: MessagingInstance) => {
      setBusy(`engine-stop-${instance.id}`);
      try {
        await api.engineStop(instance.id);
        toast.success("内置引擎已彻底关闭（容器已停止，不再占用内存）");
        await loadAll();
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : "关闭内置引擎失败");
      } finally {
        setBusy(null);
      }
    },
    [loadAll],
  );

  const handleEngineStop = useCallback(async () => {
    if (loginInstance === null) return;
    setBusy("engine-stop");
    try {
      await api.engineStop(loginInstance.id);
      toast.success("内置引擎已彻底关闭（容器已停止，不再占用内存）");
      setLoginInstance(null);
      await loadAll();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "关闭内置引擎失败");
    } finally {
      setBusy(null);
    }
  }, [loadAll, loginInstance]);

  // 不自动启动引擎（避免占用内存），仅保留手动「启动内置引擎」

  const handleSaveConfig = useCallback(async () => {
    if (loginInstance === null) return;
    setBusy("save-config");
    try {
      const updated = await api.updateConfig(loginInstance.id, {
        webui_url: editWebuiUrl.trim(),
        api_base_url: editApiBaseUrl.trim(),
        proxy_url: editProxyUrl.trim(),
        sign_url: editSignUrl.trim(),
        engine_mirror: editMirror.trim(),
      });
      setLoginInstance(updated);
      setShowAdvanced(false);
      toast.success("配置已保存，正在重新检测");
      await loadAll();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "保存配置失败");
    } finally {
      setBusy(null);
    }
  }, [editApiBaseUrl, editProxyUrl, editSignUrl, editWebuiUrl, loadAll, loginInstance]);

  const handleAddQQ = useCallback(async () => {
    setBusy("add");
    try {
      const instance = await api.createInstance({
        kind: "qq",
        name: "QQ 机器人",
        config: {},
      });
      await loadAll();
      setSelectedId(instance.id);
      setLoginInstance(instance);
      toast.success("实例已创建，请扫描二维码登录");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "添加失败");
    } finally {
      setBusy(null);
    }
  }, [loadAll]);

  const openInstance = useCallback(async (instance: MessagingInstance) => {
    setSelectedId(instance.id);
    setActiveChat(null);
    setMessages([]);
    try {
      const [conversationList, groupList] = await Promise.all([
        api.conversations(instance.id),
        api.groups(instance.id),
      ]);
      setConversations(conversationList);
      setGroups(groupList);
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "加载会话失败");
    }
  }, []);

  const selectConversation = useCallback(
    async (conversation: MessagingConversation) => {
      if (selectedId === null) return;
      setActiveChat(conversation);
      try {
        setMessages(
          await api.messages(selectedId, conversation.session ?? conversation.chat_id, 50),
        );
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : "加载消息失败");
      }
    },
    [selectedId],
  );

  const handleSend = useCallback(async () => {
    if (selectedId === null || activeChat === null || !sendText.trim()) return;
    setBusy("send");
    try {
      await api.sendMessage(selectedId, {
        chat_id: activeChat.session ?? activeChat.chat_id,
        chat_type: activeChat.chat_type,
        text: sendText.trim(),
      });
      setSendText("");
      setMessages(await api.messages(selectedId, activeChat.session ?? activeChat.chat_id, 50));
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "发送失败");
    } finally {
      setBusy(null);
    }
  }, [activeChat, selectedId, sendText]);

  const handleConnect = useCallback(
    async (instance: MessagingInstance) => {
      setBusy(`connect-${instance.id}`);
      try {
        await api.connect(instance.id);
        toast.success("已连接");
        await loadAll();
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : "连接失败");
      } finally {
        setBusy(null);
      }
    },
    [loadAll],
  );

  const handleDisconnect = useCallback(
    async (instance: MessagingInstance) => {
      setBusy(`disconnect-${instance.id}`);
      try {
        await api.disconnect(instance.id);
        toast.success("已断开");
        await loadAll();
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : "断开失败");
      } finally {
        setBusy(null);
      }
    },
    [loadAll],
  );

  const handleLoginStatus = useCallback(async () => {
    if (loginInstance === null) return;
    try {
      const state = await api.getLoginStatus(loginInstance.id);
      if (state.logged_in) {
        toast.success(`登录成功：${state.account_name || state.account_id}`);
        setLoginInstance(null);
        await loadAll();
        await openInstance(loginInstance);
      } else {
        toast.error(state.message || "尚未登录，请先扫码");
      }
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "查询登录状态失败");
    }
  }, [loadAll, loginInstance, openInstance]);

  const handleDelete = useCallback(
    async (instance: MessagingInstance) => {
      if (!window.confirm(`确认删除实例「${instance.name}」？`)) return;
      try {
        await api.deleteInstance(instance.id);
        if (selectedId === instance.id) {
          setSelectedId(null);
          setConversations([]);
          setGroups([]);
          setMessages([]);
        }
        toast.success("已删除");
        await loadAll();
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : "删除失败");
      }
    },
    [loadAll, selectedId],
  );

  const handleGroupAction = useCallback(
    async (group: MessagingGroup, action: string) => {
      const memberId = window.prompt(
        action === "kick" ? `输入要踢出群 ${group.name} 的 QQ 号` : `输入要禁言（分钟）的 QQ 号`,
      );
      if (!memberId) return;
      try {
        await api.groupAction(selectedId ?? 0, group.group_id, {
          action,
          member_id: memberId,
          duration_seconds: action === "ban" ? 10 : 0,
        });
        toast.success("操作成功");
      } catch (error: unknown) {
        toast.error(error instanceof Error ? error.message : "操作失败");
      }
    },
    [selectedId],
  );

  const selectedInstance = instances.find((item) => item.id === selectedId) ?? null;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Topbar
        title="消息插件"
        subtitle="添加 QQ 机器人 → 扫码登录 → 直接收发消息、管理群"
        actions={
          <Button disabled={busy === "add"} variant="default" size="sm" onClick={handleAddQQ}>
            {busy === "add" ? <Spin size="sm" /> : <IconPlus size={14} />}
            添加 QQ
          </Button>
        }
      />

      {loading ? (
        <Empty size="compact" aria-busy="true">
          <EmptyMedia>
            <Spin size="md" />
          </EmptyMedia>
          <EmptyDescription>加载消息插件...</EmptyDescription>
        </Empty>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {plugins.map((plugin) => (
              <Card key={plugin.key} className="block py-0 flex flex-col gap-2 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-semibold text-gh-text">
                    <IconBell size={16} className="text-gh-accent" />
                    {plugin.display_name}
                  </div>
                  <Badge variant="outline" style={tint(plugin.available ? "#3fb950" : "#6e7681")}>
                    {plugin.available ? "可用" : "规划中"}
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-gh-text-secondary">
                  {plugin.description}
                </p>
                {plugin.capabilities.risk_notice && (
                  <p className="text-xs leading-relaxed text-gh-danger/80">
                    {plugin.capabilities.risk_notice}
                  </p>
                )}
              </Card>
            ))}
          </div>

          <GithubAppConnect />
          <GithubUserConnect />
          <h2 className="mt-6 mb-2 text-sm font-semibold text-gh-text">我的实例</h2>
          {instances.length === 0 ? (
            <Empty size="compact">
              <EmptyDescription>还没有实例，点右上角「添加 QQ」即可开始</EmptyDescription>
            </Empty>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {instances.map((instance) => (
                <Card
                  key={instance.id}
                  data-selected={selectedId === instance.id || undefined}
                  onClick={() => openInstance(instance)}
                  className="block py-0 cursor-pointer hover:border-gh-text-muted data-[selected]:border-gh-accent data-[selected]:bg-gh-accent/5 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-gh-text">
                        <span className="truncate">{instance.name}</span>
                        <Badge variant="outline" style={tint(statusColor(instance.status))}>
                          {statusLabel(instance.status)}
                        </Badge>
                      </div>
                      <div className="mt-1 text-xs text-gh-text-secondary">
                        {instance.kind.toUpperCase()} · {instance.config.api_base_url || "本地默认"}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {instance.status === "online" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDisconnect(instance)}
                        >
                          断开
                        </Button>
                      ) : (
                        <Button
                          disabled={busy === `connect-${instance.id}`}
                          size="sm"
                          variant="ghost"
                          onClick={() => handleConnect(instance)}
                        >
                          {busy === `connect-${instance.id}` && <Spin size="sm" />}
                          连接
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setLoginInstance(instance)}>
                        {<IconLink size={14} />}
                        扫码
                      </Button>
                      {instance.config.embedded_engine === "true" && (
                        <Button
                          disabled={busy === `engine-stop-${instance.id}`}
                          size="sm"
                          variant="destructive"
                          title="彻底关闭内置引擎（停止容器，释放内存）"
                          onClick={() => {
                            if (loginInstance === null) {
                              setLoginInstance(instance);
                            }
                            void handleEngineStopCard(instance);
                          }}
                        >
                          {busy === `engine-stop-${instance.id}` ? (
                            <Spin size="sm" />
                          ) : (
                            <IconZap size={14} />
                          )}
                          关
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDelete(instance)}
                      >
                        {<IconTrash size={14} />}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {selectedInstance && (
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Card className="block py-0 p-4">
                <h3 className="mb-2 text-sm font-semibold text-gh-text">会话</h3>
                <div className="max-h-80 space-y-1 overflow-y-auto">
                  {conversations.length === 0 ? (
                    <Empty size="compact">
                      <EmptyDescription>无会话（需先扫码登录）</EmptyDescription>
                    </Empty>
                  ) : (
                    conversations.map((conversation) => (
                      <button
                        key={`${conversation.chat_type}-${conversation.chat_id}`}
                        type="button"
                        onClick={() => selectConversation(conversation)}
                        className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                          activeChat?.chat_id === conversation.chat_id
                            ? "bg-gh-accent/10 text-gh-accent"
                            : "text-gh-text hover:bg-gh-border/40"
                        }`}
                      >
                        <span className="truncate">
                          {conversation.name || conversation.chat_id}
                        </span>
                        <Badge
                          variant="outline"
                          style={tint(conversation.chat_type === "group" ? "#a371f7" : "#58a6ff")}
                        >
                          {conversation.chat_type === "group" ? "群" : "私聊"}
                        </Badge>
                      </button>
                    ))
                  )}
                </div>
              </Card>

              <Card className="block py-0 flex flex-col p-4">
                <h3 className="mb-2 text-sm font-semibold text-gh-text">
                  {activeChat ? activeChat.name || activeChat.chat_id : "消息"}
                </h3>
                <div className="flex-1 space-y-2 overflow-y-auto">
                  {messages.length === 0 ? (
                    <Empty size="compact">
                      <EmptyDescription>选择会话查看消息</EmptyDescription>
                    </Empty>
                  ) : (
                    messages.map((message) => (
                      <div
                        key={`${message.message_id}-${message.created_at}`}
                        className={`max-w-[85%] rounded-lg border px-3 py-2 text-xs ${
                          message.direction === "outbound"
                            ? "ml-auto border-gh-accent/40 bg-gh-accent/10"
                            : "border-gh-border bg-gh-canvas-inset"
                        }`}
                      >
                        <div className="mb-0.5 text-gh-text-secondary">
                          {message.direction === "outbound"
                            ? "我"
                            : message.sender_name || message.sender_id}
                        </div>
                        <div className="whitespace-pre-wrap text-gh-text">{message.text}</div>
                      </div>
                    ))
                  )}
                </div>
                {activeChat && (
                  <div className="mt-3 flex gap-2">
                    <input
                      value={sendText}
                      onChange={(event) => setSendText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") handleSend();
                      }}
                      placeholder="输入消息，Enter 发送"
                      className="flex-1 rounded-md border border-gh-border bg-gh-canvas-inset px-3 py-1.5 text-sm text-gh-text placeholder:text-gh-text-secondary focus:border-gh-accent focus:outline-hidden"
                    />
                    <Button
                      disabled={busy === "send"}
                      variant="default"
                      size="sm"
                      onClick={handleSend}
                    >
                      {busy === "send" ? <Spin size="sm" /> : <IconZap size={14} />}
                      发送
                    </Button>
                  </div>
                )}
              </Card>

              <Card className="block py-0 p-4">
                <h3 className="mb-2 text-sm font-semibold text-gh-text">群组管理</h3>
                <div className="max-h-80 space-y-1 overflow-y-auto">
                  {groups.length === 0 ? (
                    <Empty size="compact">
                      <EmptyDescription>无群组</EmptyDescription>
                    </Empty>
                  ) : (
                    groups.map((group) => (
                      <div
                        key={group.group_id}
                        className="flex items-center justify-between rounded-md border border-gh-border px-2 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-gh-text">{group.name}</div>
                          <div className="text-gh-text-secondary">
                            {group.group_id} · {group.member_count} 人
                          </div>
                        </div>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleGroupAction(group, "kick")}
                          >
                            踢人
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleGroupAction(group, "ban")}
                          >
                            禁言
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Card>
            </div>
          )}
        </div>
      )}

      {loginInstance && (
        <Dialog
          open={true}
          onOpenChange={(open) => {
            if (!open) setLoginInstance(null);
          }}
        >
          <DialogContent
            className="max-h-[calc(100vh-2rem)] overflow-y-auto"
            aria-describedby={undefined}
          >
            <DialogHeader>
              <DialogTitle>扫描二维码登录 QQ</DialogTitle>
            </DialogHeader>
            {probing ? (
              <Empty size="compact" aria-busy="true">
                <EmptyMedia>
                  <Spin size="md" />
                </EmptyMedia>
                <EmptyDescription>正在检测服务...</EmptyDescription>
              </Empty>
            ) : loginInstance.config.embedded_engine === "true" ? (
              probe?.api_reachable ? (
                <div className="flex flex-col items-center gap-3">
                  <p className="text-center text-xs text-gh-text-secondary">
                    用手机 QQ 扫描下方二维码，登录后本实例即可开始收发消息
                  </p>
                  {qrUrl ? (
                    <div className="flex flex-col items-center gap-2">
                      <img
                        src={qrUrl}
                        alt="QQ 登录二维码"
                        className="h-72 w-72 rounded-lg border border-gh-border bg-white object-contain p-2"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleRefreshQr()}
                      >
                        <IconRefresh className="h-3.5 w-3.5" />
                        刷新二维码
                      </Button>
                      <p className="text-center text-xs text-gh-text-secondary">
                        二维码失效或无法扫码时，点击上方按钮刷新
                      </p>
                    </div>
                  ) : (
                    <Empty size="compact" aria-busy="true">
                      <EmptyMedia>
                        <Spin size="md" />
                      </EmptyMedia>
                      <EmptyDescription>正在获取二维码...</EmptyDescription>
                    </Empty>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="rounded-lg border border-gh-danger/40 bg-gh-danger/10 px-3 py-2 text-xs text-gh-danger">
                    {busy === "engine-start"
                      ? "正在下载并启动内置引擎（首次需联网下载，可能需几分钟）..."
                      : (probe?.message ?? "内置引擎尚未启动")}
                  </div>
                  <ol className="list-decimal space-y-1 pl-4 text-xs text-gh-text-secondary">
                    <li>系统会自动下载并运行 QQ 协议引擎（首次需联网，之后无需安装任何东西）</li>
                    <li>安装完成后自动显示二维码，用手机 QQ 扫码即可</li>
                    <li>
                      如自动下载失败（网络无法访问 Docker Hub
                      时），可在「高级设置」填写镜像加速源后重试
                    </li>
                  </ol>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((value) => !value)}
                    className="self-start text-xs text-gh-accent hover:underline"
                  >
                    {showAdvanced ? "收起高级设置" : "高级设置（修改引擎端口/地址）"}
                  </button>
                  {showAdvanced && (
                    <div className="grid grid-cols-1 gap-2">
                      <Field label="OneBot API 地址">
                        <Input
                          placeholder="http://127.0.0.1:3000"
                          value={editApiBaseUrl}
                          onChange={(event) => setEditApiBaseUrl(event.target.value)}
                        />
                      </Field>
                      <Field label="事件回调地址（可选）">
                        <Input
                          placeholder="http://127.0.0.1:8000/api/v1/messaging/events/qq"
                          value={editWebuiUrl}
                          onChange={(event) => setEditWebuiUrl(event.target.value)}
                        />
                      </Field>
                      <Field label="代理地址（留空则使用系统默认代理）">
                        <Input
                          placeholder="http://127.0.0.1:7890"
                          value={editProxyUrl}
                          onChange={(event) => setEditProxyUrl(event.target.value)}
                        />
                      </Field>
                      <Field label="签名服务器 sign_url（留空自动使用官方）">
                        <Input
                          placeholder="https://sign.lagrangecore.org/api/sign/46494"
                          value={editSignUrl}
                          onChange={(event) => setEditSignUrl(event.target.value)}
                        />
                      </Field>
                      <Field label="引擎镜像源（可选；Docker Hub 不可达时填加速源，如 docker.m.daocloud.io）">
                        <Input
                          placeholder="docker.m.daocloud.io"
                          value={editMirror}
                          onChange={(event) => setEditMirror(event.target.value)}
                        />
                      </Field>
                      <Button
                        disabled={busy === "save-config"}
                        size="sm"
                        variant="default"
                        onClick={() => void handleSaveConfig()}
                      >
                        {busy === "save-config" && <Spin size="sm" />}
                        保存并重新检测
                      </Button>
                    </div>
                  )}
                </div>
              )
            ) : probe?.webui_reachable ? (
              <div className="flex flex-col items-center gap-3">
                <p className="text-center text-xs text-gh-text-secondary">
                  用手机 QQ 扫描下方二维码，登录后本实例即可开始收发消息
                </p>
                <iframe
                  title="NapCat 登录二维码"
                  src={loginInstance.config.webui_url}
                  className="h-80 w-full rounded-lg border border-gh-border bg-white"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <div className="rounded-lg border border-gh-danger/40 bg-gh-danger/10 px-3 py-2 text-xs text-gh-danger">
                  {probe?.message ?? "NapCat 服务不可达"}
                </div>
                <ol className="list-decimal space-y-1 pl-4 text-xs text-gh-text-secondary">
                  <li>在本机或服务器启动 NapCat（默认 WebUI 6099 / API 3000）</li>
                  <li>确认地址无误后点击「重新检测」</li>
                  <li>若 NapCat 不在默认地址，展开「高级设置」修改</li>
                </ol>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((value) => !value)}
                  className="self-start text-xs text-gh-accent hover:underline"
                >
                  {showAdvanced ? "收起高级设置" : "高级设置（修改 NapCat 地址）"}
                </button>
                {showAdvanced && (
                  <div className="grid grid-cols-1 gap-2">
                    <Field label="NapCat WebUI 地址（二维码）">
                      <Input
                        placeholder="http://127.0.0.1:6099/webui"
                        value={editWebuiUrl}
                        onChange={(event) => setEditWebuiUrl(event.target.value)}
                      />
                    </Field>
                    <Field label="OneBot API 地址">
                      <Input
                        placeholder="http://127.0.0.1:3000"
                        value={editApiBaseUrl}
                        onChange={(event) => setEditApiBaseUrl(event.target.value)}
                      />
                    </Field>
                    <Field label="签名服务器 sign_url（留空自动使用官方）">
                      <Input
                        placeholder="https://sign.lagrangecore.org/api/sign/46494"
                        value={editSignUrl}
                        onChange={(event) => setEditSignUrl(event.target.value)}
                      />
                    </Field>
                    <Button
                      disabled={busy === "save-config"}
                      size="sm"
                      variant="default"
                      onClick={() => void handleSaveConfig()}
                    >
                      {busy === "save-config" && <Spin size="sm" />}
                      保存并重新检测
                    </Button>
                  </div>
                )}
              </div>
            )}
            <DialogFooter>
              {loginInstance.config.embedded_engine === "true" ? (
                probe?.api_reachable ? (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setLoginInstance(null)}>
                      关闭
                    </Button>
                    <Button
                      disabled={busy === "login-status"}
                      size="sm"
                      variant="default"
                      onClick={handleLoginStatus}
                    >
                      {busy === "login-status" ? <Spin size="sm" /> : <IconRefresh size={14} />}
                      我已扫码，完成登录
                    </Button>
                    <Button
                      disabled={busy === "engine-stop"}
                      size="sm"
                      variant="destructive"
                      onClick={() => void handleEngineStop()}
                    >
                      {busy === "engine-stop" ? <Spin size="sm" /> : <IconZap size={14} />}
                      停止引擎
                    </Button>
                  </>
                ) : (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => setLoginInstance(null)}>
                      关闭
                    </Button>
                    <Button
                      disabled={busy === "engine-start"}
                      size="sm"
                      variant="default"
                      onClick={() => void handleEngineStart()}
                    >
                      {busy === "engine-start" ? <Spin size="sm" /> : <IconZap size={14} />}
                      启动内置引擎
                    </Button>
                  </>
                )
              ) : probe?.webui_reachable ? (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      window.open(loginInstance.config.webui_url, "_blank", "noopener,noreferrer")
                    }
                  >
                    新窗口打开
                  </Button>
                  <Button
                    disabled={busy === "login-status"}
                    size="sm"
                    variant="default"
                    onClick={handleLoginStatus}
                  >
                    {busy === "login-status" ? <Spin size="sm" /> : <IconRefresh size={14} />}
                    我已扫码，完成登录
                  </Button>
                </>
              ) : (
                <>
                  <Button size="sm" variant="ghost" onClick={() => setLoginInstance(null)}>
                    关闭
                  </Button>
                  <Button
                    disabled={probing}
                    size="sm"
                    variant="default"
                    onClick={() => void runProbe(loginInstance)}
                  >
                    {probing ? <Spin size="sm" /> : <IconRefresh size={14} />}
                    重新检测
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
