import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyDescription, EmptyMedia } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useEffect } from "react";
import { IconPlus } from "../components/icons";
import { Topbar } from "../components/layout";
import { GithubAppConnect } from "./impl/GithubAppConnect";
import { GithubUserConnect } from "./impl/GithubUserConnect";
import { InstanceConsole } from "./messaging/InstanceConsole";
import { InstanceList } from "./messaging/InstanceList";
import { PluginCatalog } from "./messaging/PluginCatalog";
import { QqLoginDialog } from "./messaging/QqLoginDialog";
import { useConsole } from "./messaging/useConsole";
import { useInstances } from "./messaging/useInstances";
import { useQqLogin } from "./messaging/useQqLogin";

/**
 * 消息插件页: 平台目录, GitHub App 与 GitHub 账号 (gh CLI) 两张接入卡片, 实例与会话; 选中实例在 ?instance=
 * 决策记录: .agents/notes/implemented/feature/2026-11-09-github-cli-account.md
 * .agents/notes/implemented/architecture/2026-12-29-web-messaging-pages-hx-ui.md
 */
export const Messaging: React.FC = () => {
  const list = useInstances();
  const chat = useConsole();
  const login = useQqLogin(list.loadAll, chat.open);
  const { instances, loading } = list;
  const selected = instances.find((item) => item.id === chat.selectedId) ?? null;

  useEffect(() => {
    if (!loading && chat.selectedId !== null && selected === null) chat.clear();
  }, [loading, chat.selectedId, selected, chat.clear]);

  const addQQ = async () => {
    const created = await list.addQQ();
    if (created) {
      chat.open(created.id);
      login.open(created);
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <Topbar
        title="消息插件"
        subtitle="添加 QQ 机器人 → 扫码登录 → 直接收发消息、管理群"
        actions={
          <Button size="sm" disabled={list.busy === "add"} onClick={() => void addQQ()}>
            {list.busy === "add" ? <Spin size="sm" /> : <IconPlus size={14} />}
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
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4 sm:p-6">
          <PluginCatalog plugins={list.plugins} />
          <GithubAppConnect />
          <GithubUserConnect />
          <section aria-labelledby="my-instances" className="flex flex-col gap-2">
            <h2 id="my-instances" className="text-sm font-semibold text-foreground">
              我的实例
            </h2>
            <InstanceList
              instances={instances}
              selectedId={chat.selectedId}
              busy={list.busy}
              onOpen={(instance) => chat.open(instance.id)}
              onConnect={(instance) => void list.connect(instance)}
              onDisconnect={(instance) => void list.disconnect(instance)}
              onLogin={login.open}
              onStopEngine={(instance) => {
                // 沿用原行为: 关引擎时一并打开该实例的登录框
                if (login.instance === null) login.open(instance);
                void list.stopEngine(instance);
              }}
              onDelete={async (instance) => {
                const ok = await list.remove(instance);
                if (ok && chat.selectedId === instance.id) chat.clear();
                return ok;
              }}
            />
          </section>
          {selected && <InstanceConsole state={chat} instanceId={selected.id} />}
        </div>
      )}

      <QqLoginDialog state={login} />
    </div>
  );
};
