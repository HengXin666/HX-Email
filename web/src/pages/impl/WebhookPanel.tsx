import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hx/ui/ui/card";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@hx/ui/ui/item";
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconKey, IconRefresh, IconZap } from "../../components/icons";
import type {
  RouterSubscription,
  RouterWebhookDelivery,
  RouterWebhookPing,
  RouterWebhookStatus,
} from "../../types/messaging";
import { errorText } from "../messaging/error_text";
import { WEBHOOK_STATUS_LABEL } from "./subscription_snippets";

interface Props {
  subscription: RouterSubscription;
  onSecret: (secret: string) => void;
  onChanged: () => void;
}

const STATUS_DOT: Record<RouterWebhookStatus, "info" | "success" | "warning" | "destructive"> = {
  queued: "info",
  sending: "info",
  sent: "success",
  held: "warning",
  failed: "destructive",
  dead: "destructive",
};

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
      toast.error(errorText(error, "读取投递记录失败"));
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
      toast.error(errorText(error, "更新失败"));
    }
  };

  const sendPing = async () => {
    try {
      setPing(await api.pingWebhook(subscription.id));
    } catch (error) {
      toast.error(errorText(error, "测试推送失败"));
    }
  };

  const rotate = async () => {
    try {
      const rotated = await api.rotateWebhookSecret(subscription.id);
      if (rotated.webhook_secret) onSecret(rotated.webhook_secret);
      toast.success("已轮换密钥，旧密钥立即失效");
    } catch (error) {
      toast.error(errorText(error, "轮换失败"));
    }
  };

  const redeliver = async (deliveryId: string) => {
    try {
      await api.redeliverWebhook(subscription.id, deliveryId);
      toast.success(`已重新排队 ${deliveryId}`);
      await load();
    } catch (error) {
      toast.error(errorText(error, "重投失败"));
    }
  };

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4 max-sm:has-data-[slot=card-action]:grid-cols-1">
        <CardTitle className="text-sm" data-testid="webhook-panel">
          Webhook 推送 · #{subscription.id}
        </CardTitle>
        <CardDescription className="text-xs">
          每批最多 50 条，带 X-HX-Router-Signature (HMAC-SHA256) 与 X-HX-Router-Delivery；返回 2xx
          才推进确认位置，失败 10 秒起翻倍重试，24 小时后放弃。
        </CardDescription>
        <CardAction className="flex flex-wrap gap-1 max-sm:col-start-1 max-sm:row-span-1 max-sm:row-start-auto max-sm:justify-self-start">
          <Button size="sm" variant="secondary" onClick={sendPing}>
            <IconZap size={12} />
            测试推送
          </Button>
          <Button size="sm" variant="ghost" onClick={rotate}>
            <IconKey size={12} />
            轮换密钥
          </Button>
          <Button size="sm" variant="ghost" onClick={load}>
            <IconRefresh size={12} />
            刷新
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void saveUrl();
          }}
        >
          <Field label="Webhook 地址" className="flex-1">
            <Input value={url} onChange={(event) => setUrl(event.target.value)} />
          </Field>
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={!url.trim() || url.trim() === subscription.webhook?.url}
          >
            保存
          </Button>
        </form>
        {ping && (
          <div
            className="flex items-center gap-2 text-xs"
            data-testid="webhook-ping"
            aria-live="polite"
          >
            <Badge variant="outline" dot={ping.ok ? "success" : "destructive"}>
              {ping.ok ? "接收端正常" : "接收端异常"}
            </Badge>
            {ping.status_code ? `HTTP ${ping.status_code} · ${ping.elapsed_ms} ms` : ping.error}
          </div>
        )}
        {deliveries.length === 0 ? (
          <p className="text-xs text-muted-foreground">还没有投递记录。</p>
        ) : (
          <ItemGroup size="sm" className="gap-1" data-testid="webhook-deliveries">
            {deliveries.map((item) => (
              <Item key={item.delivery_id} size="sm" variant="muted">
                <ItemContent className="min-w-0">
                  <ItemTitle className="flex flex-wrap items-center gap-2">
                    <code className="font-mono">{item.delivery_id}</code>
                    <Badge variant="outline" dot={STATUS_DOT[item.status] ?? "muted"}>
                      {WEBHOOK_STATUS_LABEL[item.status] ?? item.status}
                    </Badge>
                    <span className="font-normal text-muted-foreground">
                      {item.messages} 条 · 第 {item.attempts} 次
                    </span>
                  </ItemTitle>
                  {item.last_error && (
                    <ItemDescription title={item.last_error}>{item.last_error}</ItemDescription>
                  )}
                </ItemContent>
                {(item.status === "dead" || item.status === "failed") && (
                  <ItemActions reveal="always">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => redeliver(item.delivery_id)}
                    >
                      重投
                    </Button>
                  </ItemActions>
                )}
              </Item>
            ))}
          </ItemGroup>
        )}
      </CardContent>
    </Card>
  );
};
