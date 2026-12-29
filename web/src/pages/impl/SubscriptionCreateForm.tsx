import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { Chip, ChipGroup } from "@hx/ui/ui/chip-group";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import type React from "react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconPlus } from "../../components/icons";
import type {
  RouterDelivery,
  RouterDirection,
  RouterSource,
  RouterSubscription,
} from "../../types/messaging";
import { errorText } from "../messaging/error_text";
import { sourceChoices } from "./subscription_snippets";

interface Props {
  sources: RouterSource[];
  onCreated: (created: RouterSubscription) => void;
}

/** New subscription: source, filter, and how it is delivered (pull or webhook). */
export const SubscriptionCreateForm: React.FC<Props> = ({ sources, onCreated }) => {
  const [form, setForm] = useState({
    source: "",
    name: "",
    contains: "",
    direction: "inbound" as RouterDirection,
    mentionSelf: false,
    excludeSelf: true,
    earliest: false,
    delivery: "pull" as RouterDelivery,
    webhookUrl: "",
  });

  const create = async () => {
    if (!form.source.trim()) {
      toast.error("先填来源，例如 qq:1/group");
      return;
    }
    if (form.delivery === "webhook" && !/^https?:\/\//.test(form.webhookUrl.trim())) {
      toast.error("Webhook 需要一个 http(s) 地址");
      return;
    }
    try {
      const created = await api.createSubscription({
        source: form.source.trim(),
        name: form.name.trim(),
        from: form.earliest ? "earliest" : "now",
        delivery: form.delivery,
        ...(form.delivery === "webhook" ? { webhook_url: form.webhookUrl.trim() } : {}),
        filter: {
          direction: form.direction,
          contains: form.contains.trim(),
          mention_self: form.mentionSelf,
          exclude_self: form.excludeSelf,
        },
      });
      toast.success(`已创建订阅 #${created.id}`);
      onCreated(created);
    } catch (error) {
      toast.error(errorText(error, "创建失败"));
    }
  };

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">新建订阅</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {sources.length > 0 && (
          <ChipGroup
            aria-label="常用来源"
            size="sm"
            variant="outline"
            value={form.source || null}
            onValueChange={(value) => value && setForm({ ...form, source: value })}
          >
            {sources.flatMap((src) =>
              sourceChoices(src.platform, src.instance_id).map((choice) => (
                <Chip key={choice} value={choice}>
                  {src.name || src.platform} · {choice}
                </Chip>
              )),
            )}
          </ChipGroup>
        )}
        <div className="grid md:grid-cols-3 gap-3">
          <Field label="来源 (会话或前缀)">
            <Input
              placeholder="qq:1/group 或 github:2/repo/owner/name"
              value={form.source}
              onChange={(event) => setForm({ ...form, source: event.target.value })}
            />
          </Field>
          <Field label="名称">
            <Input
              placeholder="例如 客服机器人"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </Field>
          <Field label="文本包含">
            <Input
              placeholder="留空表示不过滤"
              value={form.contains}
              onChange={(event) => setForm({ ...form, contains: event.target.value })}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <Field label="投递方式" className="w-56">
            <OptionSelect<RouterDelivery>
              value={form.delivery}
              onValueChange={(delivery) => setForm({ ...form, delivery })}
              options={[
                { value: "pull", label: "拉取 (长轮询 / SSE / WS)" },
                { value: "webhook", label: "Webhook 推送" },
              ]}
            />
          </Field>
          {form.delivery === "webhook" && (
            <div className="flex-1 min-w-64">
              <Field label="Webhook 地址">
                <Input
                  placeholder="https://your-agent.example/hx-hook"
                  value={form.webhookUrl}
                  onChange={(event) => setForm({ ...form, webhookUrl: event.target.value })}
                />
              </Field>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <Field label="方向" className="w-32">
            <OptionSelect<RouterDirection>
              value={form.direction}
              onValueChange={(direction) => setForm({ ...form, direction })}
              options={[
                { value: "inbound", label: "入站" },
                { value: "outbound", label: "出站" },
                { value: "both", label: "双向" },
              ]}
            />
          </Field>
          <Field orientation="horizontal" label="排除自己发的">
            <Checkbox
              checked={form.excludeSelf}
              onCheckedChange={(state) => setForm({ ...form, excludeSelf: state === true })}
            />
          </Field>
          <Field orientation="horizontal" label="只要 @我">
            <Checkbox
              checked={form.mentionSelf}
              onCheckedChange={(state) => setForm({ ...form, mentionSelf: state === true })}
            />
          </Field>
          <Field orientation="horizontal" label="从最早的消息开始">
            <Checkbox
              checked={form.earliest}
              onCheckedChange={(state) => setForm({ ...form, earliest: state === true })}
            />
          </Field>
          <Button onClick={create}>
            <IconPlus size={14} />
            创建订阅
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};
