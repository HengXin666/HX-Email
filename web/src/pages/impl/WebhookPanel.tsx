import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card } from "@hx/ui/ui/card";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconKey, IconRefresh, IconZap } from "../../components/icons";
import type {
  RouterSubscription,
  RouterWebhookDelivery,
  RouterWebhookPing,
  RouterWebhookStatus,
} from "../../types/messaging";
import { tint } from "../../utils/tint";
import { WEBHOOK_STATUS_LABEL } from "./subscription_snippets";

interface Props {
  subscription: RouterSubscription;
  onSecret: (secret: string) => void;
  onChanged: () => void;
}

const STATUS_COLOR: Record<RouterWebhookStatus, string> = {
  queued: "#58a6ff",
  sending: "#58a6ff",
  sent: "#3fb950",
  held: "#d29922",
  failed: "#f85149",
  dead: "#f85149",
};

const message = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

/** Webhook side of one subscription: target, test ping, secret rotation, delivery log. */
export const WebhookPanel: React.FC<Props> = ({ subscription, onSecret, onChanged }) => {
  const [url, setUrl] = useState(subscription.webhook?.url ?? "");
  const [deliveries, setDeliveries] = useState<RouterWebhookDelivery[]>([]);
  const [ping, setPing] = useState<RouterWebhookPing | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api.listWebhookDeliveries(subscription.id);
      setDeliveries(data.deliveries);
    } catch (error) {
      toast.error(message(error, "读取投递记录失败"));
    }
  }, [subscription.id]);

  useEffect(() => {
    setUrl(subscription.webhook?.url ?? "");
    setPing(null);
    void load();
  }, [subscription.id, subscription.webhook?.url, load]);

  const saveUrl = async () => {
    try {
      await api.updateSubscription(subscription.id, { webhook_url: url.trim() });
      toast.success("已更新 Webhook 地址");
      onChanged();
    } catch (error) {
      toast.error(message(error, "更新失败"));
    }
  };

  const sendPing = async () => {
    try {
      setPing(await api.pingWebhook(subscription.id));
    } catch (error) {
      toast.error(message(error, "测试推送失败"));
    }
  };

  const rotate = async () => {
    try {
      const rotated = await api.rotateWebhookSecret(subscription.id);
      if (rotated.webhook_secret) onSecret(rotated.webhook_secret);
      toast.success("已轮换密钥，旧密钥立即失效");
    } catch (error) {
      toast.error(message(error, "轮换失败"));
    }
  };

  const redeliver = async (deliveryId: string) => {
    try {
      await api.redeliverWebhook(subscription.id, deliveryId);
      toast.success(`已重新排队 ${deliveryId}`);
      await load();
    } catch (error) {
      toast.error(message(error, "重投失败"));
    }
  };

  return (
    <Card className="block py-0 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold text-gh-text flex-1" data-testid="webhook-panel">
          Webhook 推送 · #{subscription.id}
        </h3>
        <Button size="sm" variant="secondary" onClick={sendPing}>
          {<IconZap size={12} />}
          测试推送
        </Button>
        <Button size="sm" variant="ghost" onClick={rotate}>
          {<IconKey size={12} />}
          轮换密钥
        </Button>
        <Button size="sm" variant="ghost" onClick={load}>
          {<IconRefresh size={12} />}
          刷新
        </Button>
      </div>
      <p className="text-xs text-gh-text-secondary">
        每批最多 50 条，带 X-HX-Router-Signature (HMAC-SHA256) 与 X-HX-Router-Delivery；返回 2xx
        才推进确认位置，失败 10 秒起翻倍重试，24 小时后放弃。
      </p>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label="Webhook 地址">
            <Input value={url} onChange={(event) => setUrl(event.target.value)} />
          </Field>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!url.trim() || url.trim() === subscription.webhook?.url}
          onClick={saveUrl}
        >
          保存
        </Button>
      </div>
      {ping && (
        <div className="text-xs" data-testid="webhook-ping">
          <Badge variant="outline" style={tint(ping.ok ? "#3fb950" : "#f85149")}>
            {ping.ok ? "接收端正常" : "接收端异常"}
          </Badge>{" "}
          {ping.status_code ? `HTTP ${ping.status_code} · ${ping.elapsed_ms} ms` : ping.error}
        </div>
      )}
      {deliveries.length === 0 ? (
        <p className="text-xs text-gh-text-secondary">还没有投递记录。</p>
      ) : (
        <ul className="divide-y divide-gh-border text-xs" data-testid="webhook-deliveries">
          {deliveries.map((item) => (
            <li key={item.delivery_id} className="py-1.5 flex items-center gap-2">
              <code className="font-mono text-gh-text">{item.delivery_id}</code>
              <Badge variant="outline" style={tint(STATUS_COLOR[item.status] ?? "#8b949e")}>
                {WEBHOOK_STATUS_LABEL[item.status] ?? item.status}
              </Badge>
              <span className="text-gh-text-muted">
                {item.messages} 条 · 第 {item.attempts} 次
              </span>
              <span className="flex-1 truncate text-gh-text-muted" title={item.last_error}>
                {item.last_error}
              </span>
              {(item.status === "dead" || item.status === "failed") && (
                <Button size="sm" variant="secondary" onClick={() => redeliver(item.delivery_id)}>
                  重投
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
};
