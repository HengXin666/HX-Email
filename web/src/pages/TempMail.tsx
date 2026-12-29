import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Empty, EmptyDescription, EmptyMedia, EmptyTitle } from "@hx/ui/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
  ItemTrigger,
} from "@hx/ui/ui/item";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconArchive, IconClock, IconPlus } from "../components/icons";
import { Topbar } from "../components/layout";
import { useApp } from "../store/AppContext";
import { useQueryState } from "./tools/shared/useQueryState";
import { TempMailCreateDialog } from "./tools/temp-mail/TempMailCreateDialog";
import { TempMailDetail } from "./tools/temp-mail/TempMailDetail";

/** 临时邮箱: 选中项在 ?id=, 窄屏列表与详情二选一 */
export const TempMail: React.FC = () => {
  const { emails, createTempMail, refreshEmails } = useApp();
  const query = useQueryState();
  const selectedId = Number(query.get("id")) || null;
  const [showCreate, setShowCreate] = useState(false);
  const [archiveId, setArchiveId] = useState<number | null>(null);

  const temps = useMemo(
    () => emails.filter((e) => e.kind === "temp" && e.status !== "archived"),
    [emails],
  );
  const selected = temps.find((e) => e.id === selectedId);
  const select = (id: number | null): void => query.update({ id });

  const handleCreate = async (label: string): Promise<boolean> => {
    try {
      const created = await createTempMail(label);
      toast.success("临时邮箱已创建");
      setShowCreate(false);
      select(created.id);
      return true;
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || "创建失败");
      return false;
    }
  };

  const handleArchive = async (id: number): Promise<void> => {
    try {
      await api.archiveTempMail(id);
      await refreshEmails();
      toast.success("已归档");
      if (selectedId === id) select(null);
    } catch (err: unknown) {
      toast.error((err as { message?: string }).message || "归档失败");
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Topbar
        title="临时邮箱"
        subtitle="基于 Cloudflare 的临时邮箱服务，用于快速注册"
        actions={
          <Button onClick={() => setShowCreate(true)}>
            <IconPlus size={14} /> 创建临时邮箱
          </Button>
        }
      />

      <div className="flex min-h-0 flex-1">
        <aside
          className={`${selected ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r md:w-80`}
        >
          <div className="flex h-12 items-center border-b px-3 text-sm font-semibold">
            我的临时邮箱 <span className="ml-1 text-muted-foreground">{temps.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {temps.length === 0 ? (
              <Empty size="compact">
                <EmptyDescription>暂无临时邮箱</EmptyDescription>
              </Empty>
            ) : (
              <ItemGroup highlight="slide" roving>
                {temps.map((e) => (
                  <Item key={e.id} active={selectedId === e.id} size="lg">
                    <ItemMedia variant="icon" className="bg-warning/10 text-warning">
                      <IconClock size={16} />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>
                        <ItemTrigger onClick={() => select(e.id)}>{e.label}</ItemTrigger>
                      </ItemTitle>
                      <ItemDescription className="font-mono">{e.address}</ItemDescription>
                      <ItemDescription>{e.updated_at}</ItemDescription>
                    </ItemContent>
                    <ItemActions reveal="always">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`归档 ${e.label}`}
                        title="归档"
                        onClick={() => setArchiveId(e.id)}
                      >
                        <IconArchive size={13} />
                      </Button>
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            )}
          </div>
        </aside>

        <section className={`${selected ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
          {selected ? (
            <TempMailDetail
              key={selected.id}
              emailId={selected.id}
              address={selected.address}
              label={selected.label}
              onBack={() => select(null)}
            />
          ) : (
            <Empty size="page">
              <EmptyMedia variant="icon">
                <IconClock size={24} />
              </EmptyMedia>
              <EmptyTitle>选择一个临时邮箱查看邮件</EmptyTitle>
            </Empty>
          )}
        </section>
      </div>

      <TempMailCreateDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={handleCreate}
      />
      <ConfirmDialog
        open={archiveId !== null}
        title="确定归档该临时邮箱？"
        confirmLabel="归档"
        tone="destructive"
        onConfirm={async () => {
          if (archiveId !== null) await handleArchive(archiveId);
          setArchiveId(null);
        }}
        onOpenChange={(open) => {
          if (!open) setArchiveId(null);
        }}
      />
    </div>
  );
};
