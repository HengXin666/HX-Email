import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Empty, EmptyMedia, EmptyTitle } from "@hx/ui/ui/empty";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconPlus, IconServer, IconZap } from "../components/icons";
import { Topbar } from "../components/layout";
import { useApp } from "../store/AppContext";
import type { Platform, UsableEmail } from "../types";
import { PlatformCreateDialog } from "./tools/platforms/PlatformCreateDialog";
import { PlatformDetail } from "./tools/platforms/PlatformDetail";
import { PlatformEditDialog } from "./tools/platforms/PlatformEditDialog";
import {
  type AddPlatformEmailPayload,
  PlatformEmailDialog,
} from "./tools/platforms/PlatformEmailDialog";
import { PlatformList } from "./tools/platforms/PlatformList";
import { PlatformRecognitionDialog } from "./tools/platforms/PlatformRecognitionDialog";
import { usePlatformBindings } from "./tools/platforms/usePlatformBindings";
import { useDebouncedQueryParam, useQueryState } from "./tools/shared/useQueryState";

const errorText = (err: unknown, fallback: string): string =>
  err instanceof Error ? err.message : fallback;

/** 平台绑定: 选中平台在 ?platform=, 搜索在 ?q=; 窄屏列表与详情二选一 */
export const Platforms: React.FC = () => {
  const {
    platforms,
    emails,
    createPlatform,
    updatePlatform,
    deletePlatform,
    createEmail,
    refreshEmails,
    refreshPlatforms,
  } = useApp();
  const query = useQueryState();
  const selectedId = Number(query.get("platform")) || null;
  const [search, setSearch] = useDebouncedQueryParam(query, "q");
  const [showCreate, setShowCreate] = useState(false);
  const [showRecognition, setShowRecognition] = useState(false);
  const [showAddEmail, setShowAddEmail] = useState(false);
  const [editing, setEditing] = useState<Platform | null>(null);
  const [deleting, setDeleting] = useState<Platform | null>(null);
  const { bindingsByPlatform, refresh: refreshBindings, addLocal } = usePlatformBindings(emails);

  const filtered = useMemo(() => {
    const needle = search.toLowerCase();
    return platforms.filter((p) => !needle || p.name.toLowerCase().includes(needle));
  }, [platforms, search]);
  const selected = platforms.find((p) => p.id === selectedId);
  const counts = useMemo(() => {
    const result: Record<number, number> = {};
    for (const p of platforms) {
      result[p.id] = bindingsByPlatform[p.id]?.length || p.binding_count || 0;
    }
    return result;
  }, [bindingsByPlatform, platforms]);
  const select = (id: number | null): void => query.update({ platform: id });

  const handleCreate = async (names: string[]): Promise<void> => {
    for (const name of names) await createPlatform(name);
  };

  const handleUpdate = async (id: number, name: string): Promise<boolean> => {
    try {
      await updatePlatform(id, name);
      toast.success("平台已更新");
      return true;
    } catch (err: unknown) {
      toast.error(errorText(err, "平台更新失败"));
      return false;
    }
  };

  const handleDelete = async (id: number): Promise<void> => {
    try {
      await deletePlatform(id);
      toast.success("平台已删除");
      if (selectedId === id) select(null);
    } catch (err: unknown) {
      toast.error(errorText(err, "平台删除失败"));
    }
  };

  const handleAddEmail = async (payload: AddPlatformEmailPayload): Promise<void> => {
    if (!selected) return;
    const newAddress = payload.address.trim();
    try {
      let usableEmail: UsableEmail | undefined;
      if (newAddress) {
        usableEmail =
          emails.find((email) => email.address.toLowerCase() === newAddress.toLowerCase()) ||
          (await createEmail(newAddress, payload.label.trim() || newAddress));
      } else if (payload.usableEmailId !== null) {
        usableEmail = emails.find((email) => email.id === payload.usableEmailId);
      }
      if (!usableEmail) return;
      const binding = await api.createBinding(
        usableEmail.id,
        selected.id,
        payload.status,
        payload.notes.trim(),
      );
      addLocal(selected.id, { ...binding, email: usableEmail });
      await Promise.all([refreshEmails(), refreshPlatforms()]);
      toast.success("邮箱已添加到平台");
      setShowAddEmail(false);
    } catch (err: unknown) {
      toast.error(errorText(err, "添加邮箱失败"));
    }
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Topbar
        title="平台绑定"
        subtitle="管理平台目录、可用邮箱绑定关系和验证状态"
        actions={
          <>
            <Button variant="outline" onClick={() => setShowRecognition(true)}>
              <IconZap size={14} /> 智能识别
            </Button>
            <Button onClick={() => setShowCreate(true)}>
              <IconPlus size={14} /> 新建平台
            </Button>
          </>
        }
      />

      <div className="flex min-h-0 flex-1">
        <aside
          className={`${selected ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r md:w-80`}
        >
          <PlatformList
            platforms={filtered}
            counts={counts}
            selectedId={selectedId}
            query={search}
            onQueryChange={setSearch}
            onSelect={select}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        </aside>
        <section className={`${selected ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
          {selected ? (
            <PlatformDetail
              key={selected.id}
              platform={selected}
              count={counts[selected.id] || 0}
              bindings={bindingsByPlatform[selected.id] ?? []}
              onAddEmail={() => setShowAddEmail(true)}
              onBack={() => select(null)}
            />
          ) : (
            <Empty size="page">
              <EmptyMedia variant="icon">
                <IconServer size={24} />
              </EmptyMedia>
              <EmptyTitle>选择一个平台查看详情</EmptyTitle>
            </Empty>
          )}
        </section>
      </div>

      <PlatformCreateDialog
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={handleCreate}
        existingPlatforms={platforms}
      />
      <PlatformRecognitionDialog
        open={showRecognition}
        onClose={() => setShowRecognition(false)}
        onAccepted={() => {
          void Promise.all([refreshEmails(), refreshPlatforms(), refreshBindings()]);
        }}
      />
      <PlatformEmailDialog
        open={showAddEmail}
        onClose={() => setShowAddEmail(false)}
        emails={emails}
        platform={selected}
        onSubmit={handleAddEmail}
      />
      <PlatformEditDialog
        platform={editing}
        onClose={() => setEditing(null)}
        onSave={handleUpdate}
      />
      <ConfirmDialog
        open={deleting !== null}
        title="确定删除该平台？"
        description={deleting?.name}
        tone="destructive"
        confirmLabel="删除"
        onConfirm={async () => {
          if (deleting) await handleDelete(deleting.id);
          setDeleting(null);
        }}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      />
    </div>
  );
};
