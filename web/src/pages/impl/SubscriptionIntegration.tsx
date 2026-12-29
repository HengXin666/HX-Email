import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { CopyField } from "@hx/ui/ui/copy-field";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconKey, IconTrash } from "../../components/icons";
import type { RouterApiKey, RouterSubscription } from "../../types/messaging";
import { errorText } from "../messaging/error_text";
import { DEFAULT_SCOPES, KeyScopeEditor, ScopePicker } from "./RouterKeyScopes";
import { buildSnippets } from "./subscription_snippets";

interface Props {
  selected: RouterSubscription | null;
  webhookSecret?: string;
}

const copyFailed = () => toast.error("复制失败，请手动复制");

/** Router API keys plus copy-paste snippets bound to the selected subscription. */
export const SubscriptionIntegration: React.FC<Props> = ({ selected, webhookSecret = "" }) => {
  const [keys, setKeys] = useState<RouterApiKey[]>([]);
  const [keyName, setKeyName] = useState("agent");
  const [scopes, setScopes] = useState<string[]>(DEFAULT_SCOPES);
  const [issued, setIssued] = useState("");
  const [tab, setTab] = useState(selected?.delivery === "webhook" ? "webhook" : "curl");

  const loadKeys = useCallback(async () => {
    try {
      const data = await api.listRouterKeys();
      setKeys(data.keys.filter((key) => !key.revoked_at));
    } catch (error) {
      toast.error(errorText(error, "读取密钥失败"));
    }
  }, []);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  const createKey = async () => {
    try {
      const created = await api.createRouterKey(keyName.trim() || "agent", scopes);
      setIssued(created.key);
      toast.success("已创建，密钥只显示这一次");
      await loadKeys();
    } catch (error) {
      toast.error(errorText(error, "创建失败"));
    }
  };

  const saveScopes = async (id: number, next: string[]) => {
    try {
      await api.updateRouterKeyScopes(id, next);
      await loadKeys();
    } catch (error) {
      toast.error(errorText(error, "修改权限失败"));
    }
  };

  const revokeKey = async (id: number) => {
    try {
      await api.revokeRouterKey(id);
      await loadKeys();
    } catch (error) {
      toast.error(errorText(error, "吊销失败"));
    }
  };

  const snippets = useMemo(
    () =>
      buildSnippets({
        baseUrl: `${window.location.origin}/api/v1`,
        token: issued || "<hxr_router_key>",
        subscriptionId: selected?.id ?? null,
        source: selected?.source ?? "",
        webhookSecret,
      }),
    [issued, selected, webhookSecret],
  );
  const current = snippets.find((item) => item.key === tab) ?? snippets[0];

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">快速对接</CardTitle>
        <CardDescription className="text-xs">
          给 Agent 发一把 hxr_ 路由密钥（按勾选的权限读写消息，任何权限都不能管理密钥或解除熔断），
          再把下面的代码贴过去。{selected ? `已代入订阅 #${selected.id}。` : "先在左边选一个订阅。"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 px-4">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void createKey();
          }}
        >
          <Field label="密钥名称" className="w-40">
            <Input value={keyName} onChange={(event) => setKeyName(event.target.value)} />
          </Field>
          <Button type="submit" size="sm" disabled={scopes.length === 0}>
            <IconKey size={12} />
            新建路由密钥
          </Button>
        </form>
        <ScopePicker value={scopes} onChange={setScopes} idPrefix="new-key" />
        {issued && (
          <CopyField
            aria-label="新路由密钥"
            value={issued}
            size="sm"
            data-testid="issued-key"
            onCopyError={copyFailed}
          />
        )}
        {keys.length > 0 && (
          <ItemGroup size="sm" className="gap-1">
            {keys.map((key) => (
              <Item key={key.id} size="sm" variant="muted" className="flex-wrap">
                <ItemContent className="min-w-0">
                  <ItemTitle className="flex flex-wrap items-center gap-2">
                    <code className="font-mono">{key.key_prefix}…</code>
                    <span>{key.name}</span>
                  </ItemTitle>
                  <ItemDescription>
                    {key.last_used_at ? `最近使用 ${key.last_used_at}` : "未使用"}
                  </ItemDescription>
                  <div className="text-xs text-muted-foreground">
                    <KeyScopeEditor keyId={key.id} scopes={key.scopes ?? []} onSave={saveScopes} />
                  </div>
                </ItemContent>
                <ItemActions reveal="always">
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`吊销 ${key.name}`}
                    onClick={() => void revokeKey(key.id)}
                  >
                    <IconTrash size={12} />
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}

        <Tabs value={current.key} onValueChange={setTab}>
          <TabsList
            variant="line"
            className="flex-wrap group-data-[orientation=horizontal]/tabs:h-auto"
          >
            {snippets.map((item) => (
              <TabsTrigger key={item.key} value={item.key}>
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
          {snippets.map((item) => (
            <TabsContent key={item.key} value={item.key} className="pt-2">
              <CopyField
                aria-label={item.label}
                copyLabel={`复制${item.label}`}
                value={item.code}
                multiline
                maxHeight={420}
                variant="muted"
                wrap="anywhere"
                onCopyError={copyFailed}
              />
            </TabsContent>
          ))}
        </Tabs>
      </CardContent>
    </Card>
  );
};
