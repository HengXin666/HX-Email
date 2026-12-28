import { Alert, AlertAction, AlertDescription } from "@hx/ui/ui/alert";
import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Field } from "@hx/ui/ui/field";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../api/client";
import type { SubscriptionSocket } from "../api/endpoints/router_hub";
import { IconRefresh } from "../components/icons";
import { Topbar } from "../components/layout";
import { OptionSelect } from "../components/OptionSelect";
import type {
  RouterEvent,
  RouterHubStats,
  RouterSocketFrame,
  RouterSource,
  RouterSubscription,
} from "../types/messaging";
import { SubscriptionCreateForm } from "./impl/SubscriptionCreateForm";
import { SubscriptionIntegration } from "./impl/SubscriptionIntegration";
import { SubscriptionList } from "./impl/SubscriptionList";
import { WebhookPanel } from "./impl/WebhookPanel";
import { errorText } from "./messaging/error_text";

const MAX_LIVE = 50;
type Transport = "sse" | "ws";

const CLOSE_REASON: Record<number, string> = {
  4401: "WebSocket 未授权",
  4404: "订阅不存在",
  4409: "订阅已暂停",
};

const SUB_PARAM = "sub";

/**
 * Persistent subscriptions on the router hub: create, watch live, ack, push, integrate; 选中订阅在 ?sub=
 * .agents/notes/implemented/architecture/2026-12-29-web-messaging-pages-hx-ui.md
 */
export const Subscriptions: React.FC = () => {
  const [items, setItems] = useState<RouterSubscription[]>([]);
  const [sources, setSources] = useState<RouterSource[]>([]);
  const [stats, setStats] = useState<RouterHubStats | null>(null);
  const [params, setParams] = useSearchParams();
  const selectedId = Number(params.get(SUB_PARAM)) || null;
  const setSelectedId = useCallback(
    (id: number | null) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (id === null) next.delete(SUB_PARAM);
          else next.set(SUB_PARAM, String(id));
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );
  const [secret, setSecret] = useState<{ id: number; value: string } | null>(null);
  const [live, setLive] = useState<RouterEvent[]>([]);
  const [lastCursor, setLastCursor] = useState("");
  const [watching, setWatching] = useState(false);
  const [autoAck, setAutoAck] = useState(false);
  const [transport, setTransport] = useState<Transport>("ws");
  const abortRef = useRef<AbortController | null>(null);
  const socketRef = useRef<SubscriptionSocket | null>(null);

  const load = useCallback(async () => {
    try {
      const [subs, srcs, hub] = await Promise.all([
        api.listSubscriptions(),
        api.routerSources(),
        api.routerHubStats(),
      ]);
      setItems(subs.subscriptions);
      setSources(srcs.sources);
      setStats(hub);
    } catch (error) {
      toast.error(errorText(error, "读取订阅失败"));
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      abortRef.current?.abort();
      socketRef.current?.close();
    };
  }, [load]);

  const selected = items.find((item) => item.id === selectedId) ?? null;

  const stopWatching = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    socketRef.current?.close();
    socketRef.current = null;
    setWatching(false);
  };

  const onFrame = (frame: RouterSocketFrame) => {
    if (frame.type === "messages") {
      setLive((prev) => [...[...frame.messages].reverse(), ...prev].slice(0, MAX_LIVE));
      setLastCursor(frame.next_cursor);
    } else if (frame.type === "acked") {
      toast.success("已确认到最新一条");
      void load();
    } else if (frame.type === "error") {
      toast.error(frame.message || frame.code);
    }
  };

  const watchSocket = (id: number) => {
    const socket = api.openSubscriptionSocket(
      id,
      onFrame,
      (code, reason) => {
        if (socketRef.current !== socket) return;
        socketRef.current = null;
        setWatching(false);
        if (code >= 4000) toast.error(CLOSE_REASON[code] ?? reason ?? "连接已关闭");
      },
      autoAck,
    );
    socketRef.current = socket;
  };

  const watchSse = (id: number) => {
    const controller = new AbortController();
    abortRef.current = controller;
    api
      .streamSubscription(
        id,
        (event) => {
          setLive((prev) => [event, ...prev].slice(0, MAX_LIVE));
          setLastCursor(event.cursor);
        },
        controller.signal,
        autoAck,
      )
      .catch((error: unknown) => {
        if (!controller.signal.aborted) toast.error(errorText(error, "订阅流已断开"));
      })
      .finally(() => {
        if (abortRef.current === controller) setWatching(false);
      });
  };

  const startWatching = (id: number) => {
    stopWatching();
    setLive([]);
    setLastCursor("");
    setWatching(true);
    if (transport === "ws") watchSocket(id);
    else watchSse(id);
  };

  const toggle = async (item: RouterSubscription) => {
    try {
      await api.updateSubscription(item.id, {
        status: item.status === "active" ? "paused" : "active",
      });
      if (item.id === selectedId) stopWatching();
      await load();
    } catch (error) {
      toast.error(errorText(error, "更新失败"));
    }
  };

  const remove = async (item: RouterSubscription) => {
    try {
      await api.deleteSubscription(item.id);
      if (item.id === selectedId) {
        stopWatching();
        setSelectedId(null);
      }
      await load();
    } catch (error) {
      toast.error(errorText(error, "删除失败"));
    }
  };

  const ackLatest = async () => {
    if (!selected || !lastCursor) return;
    if (socketRef.current) {
      socketRef.current.ack(lastCursor);
      return;
    }
    try {
      await api.ackSubscription(selected.id, lastCursor);
      toast.success("已确认到最新一条");
      await load();
    } catch (error) {
      toast.error(errorText(error, "确认失败"));
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Topbar
        title="消息订阅"
        subtitle="持久订阅 QQ / GitHub 消息：长轮询、SSE、WebSocket 拉取，或 Webhook 推送"
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <IconRefresh size={12} />
            刷新
          </Button>
        }
      />
      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
          <div className="flex flex-wrap gap-2" data-testid="hub-stats">
            <Badge variant="outline" dot="info" live={(stats?.waiting ?? 0) > 0}>
              正在等待 {stats?.waiting ?? 0}
            </Badge>
            <Badge variant="outline" dot="success">
              已分发 {stats?.published ?? 0} 条
            </Badge>
            <Badge variant="outline">订阅 {items.length}</Badge>
            <Badge variant="outline" dot="warning">
              Webhook {stats?.webhook_subscriptions ?? 0}
            </Badge>
          </div>

          <SubscriptionCreateForm
            sources={sources}
            onCreated={(created) => {
              setSelectedId(created.id);
              if (created.webhook_secret)
                setSecret({ id: created.id, value: created.webhook_secret });
              void load();
            }}
          />

          {secret && (
            <Alert variant="success">
              <AlertDescription className="space-y-2">
                <span>订阅 #{secret.id} 的 Webhook 密钥，只显示这一次：</span>
                <CopyField
                  aria-label={`订阅 #${secret.id} 的 Webhook 密钥`}
                  value={secret.value}
                  size="sm"
                  data-testid="webhook-secret"
                />
              </AlertDescription>
              <AlertAction>
                <Button size="sm" variant="ghost" onClick={() => setSecret(null)}>
                  我已保存
                </Button>
              </AlertAction>
            </Alert>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <SubscriptionList
              items={items}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onWatch={(id) => {
                setSelectedId(id);
                startWatching(id);
              }}
              onToggle={(item) => void toggle(item)}
              onRemove={remove}
            />

            <Card className="gap-3 py-4">
              <CardHeader className="flex flex-wrap items-center gap-2 px-4">
                <CardTitle className="flex-1 text-sm">
                  实时事件 {selected ? `· #${selected.id}` : ""}
                </CardTitle>
                <OptionSelect
                  value={transport}
                  onChange={(value) => {
                    stopWatching();
                    setTransport(value as Transport);
                  }}
                  options={[
                    { value: "ws", label: "WebSocket" },
                    { value: "sse", label: "SSE" },
                  ]}
                  className="w-32"
                />
                <Field orientation="horizontal" label="推出即确认">
                  <Checkbox
                    checked={autoAck}
                    onCheckedChange={(state) => setAutoAck(state === true)}
                  />
                </Field>
                {watching ? (
                  <Button variant="outline" size="sm" onClick={stopWatching}>
                    停止
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!selected || selected.status !== "active"}
                    onClick={() => selected && startWatching(selected.id)}
                  >
                    开始
                  </Button>
                )}
                <Button size="sm" variant="secondary" disabled={!lastCursor} onClick={ackLatest}>
                  确认到最新
                </Button>
              </CardHeader>
              <CardContent className="px-4">
                {live.length === 0 ? (
                  <p className="text-xs text-muted-foreground" aria-live="polite">
                    {watching ? "已连接，等待新消息…" : "选一个订阅点“实时查看”。"}
                  </p>
                ) : (
                  <ul
                    className="max-h-96 space-y-2 overflow-auto"
                    data-testid="live-events"
                    aria-live="polite"
                  >
                    {live.map((event) => (
                      <li key={event.cursor} className="rounded-md border p-2">
                        <div className="flex gap-2 text-[11px] text-muted-foreground">
                          <span>{event.kind || event.platform}</span>
                          <code className="flex-1 truncate font-mono">
                            {event.address || event.session}
                          </code>
                          <span>{event.occurred_at}</span>
                        </div>
                        <div className="mt-1 break-words text-sm text-foreground">
                          <span className="text-brand">{event.sender.name || event.sender.id}</span>
                          ：{event.text}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>

          {selected?.delivery === "webhook" && (
            <WebhookPanel
              subscription={selected}
              onSecret={(value) => setSecret({ id: selected.id, value })}
              onChanged={() => void load()}
            />
          )}

          <SubscriptionIntegration
            selected={selected}
            webhookSecret={secret && secret.id === selected?.id ? secret.value : ""}
          />
        </div>
      </div>
    </div>
  );
};
