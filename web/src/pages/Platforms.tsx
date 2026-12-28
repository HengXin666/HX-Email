import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card } from "@hx/ui/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { AnimatePresence, motion } from "framer-motion";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import {
  IconEdit,
  IconLink,
  IconPlus,
  IconSearch,
  IconServer,
  IconShield,
  IconTrash,
  IconZap,
} from "../components/icons";
import { Topbar } from "../components/layout";
import { OptionSelect } from "../components/OptionSelect";
import { useApp } from "../store/AppContext";
import type { BindingStatus, Platform, PlatformBinding, UsableEmail } from "../types";
import { tint } from "../utils/tint";
import { PlatformCreateModal } from "./impl/PlatformCreateModal";
import { PlatformLogo } from "./impl/PlatformLogo";
import { PlatformRecognitionModal } from "./impl/PlatformRecognitionModal";

type PlatformEmailBinding = PlatformBinding & { email: UsableEmail };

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

  const [query, setQuery] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [showRecognition, setShowRecognition] = useState(false);
  const [showAddEmail, setShowAddEmail] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedPlatformId, setSelectedPlatformId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [bindingsByPlatform, setBindingsByPlatform] = useState<
    Record<number, PlatformEmailBinding[]>
  >({});

  const filtered = useMemo(
    () =>
      platforms.filter((p) => (!query ? true : p.name.toLowerCase().includes(query.toLowerCase()))),
    [platforms, query],
  );

  const selected = platforms.find((p) => p.id === selectedPlatformId);
  const refreshBindingMap = useCallback(async (): Promise<void> => {
    const entries = await Promise.all(
      emails.map(async (email) => {
        try {
          const bindings = await api.listBindings(email.id);
          return { email, bindings };
        } catch {
          return { email, bindings: [] as PlatformBinding[] };
        }
      }),
    );
    const next: Record<number, PlatformEmailBinding[]> = {};
    entries.forEach(({ email, bindings }) => {
      bindings.forEach((binding) => {
        const platformId = binding.platform.id;
        next[platformId] = [...(next[platformId] || []), { ...binding, email }];
      });
    });
    setBindingsByPlatform((current) => {
      const merged: Record<number, PlatformEmailBinding[]> = { ...next };
      Object.entries(current).forEach(([platformId, bindings]) => {
        const id = Number(platformId);
        const known = new Set((merged[id] || []).map((binding) => binding.id));
        const missing = bindings.filter((binding) => !known.has(binding.id));
        if (missing.length > 0) merged[id] = [...(merged[id] || []), ...missing];
      });
      return merged;
    });
  }, [emails]);

  useEffect(() => {
    void refreshBindingMap();
  }, [refreshBindingMap]);

  const selectedBindings = useMemo(
    () => (selected ? bindingsByPlatform[selected.id] || [] : []),
    [bindingsByPlatform, selected],
  );
  const bindingCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    platforms.forEach((platform) => {
      counts[platform.id] = bindingsByPlatform[platform.id]?.length || platform.binding_count || 0;
    });
    return counts;
  }, [bindingsByPlatform, platforms]);

  const handleCreate = async (names: string[]): Promise<void> => {
    for (const name of names) {
      await createPlatform(name);
    }
  };

  const handleUpdate = async (): Promise<void> => {
    if (!editingId || !editName.trim()) return;
    try {
      await updatePlatform(editingId, editName.trim());
      toast.success("平台已更新");
      setEditingId(null);
      setEditName("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "平台更新失败");
    }
  };

  const handleDelete = async (id: number): Promise<void> => {
    if (!confirm("确定删除该平台？")) return;
    try {
      await deletePlatform(id);
      toast.success("平台已删除");
      if (selectedPlatformId === id) setSelectedPlatformId(null);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "平台删除失败");
    }
  };

  const handleAddEmailToPlatform = async (payload: AddPlatformEmailPayload): Promise<void> => {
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
      setBindingsByPlatform((current) => {
        const platformBindings = current[selected.id] || [];
        if (platformBindings.some((item) => item.id === binding.id)) return current;
        return {
          ...current,
          [selected.id]: [...platformBindings, { ...binding, email: usableEmail }],
        };
      });
      await Promise.all([refreshEmails(), refreshPlatforms()]);
      toast.success("邮箱已添加到平台");
      setShowAddEmail(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "添加邮箱失败");
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
      <Topbar
        title="平台绑定"
        subtitle="管理平台目录、可用邮箱绑定关系和验证状态"
        actions={
          <>
            <Button variant="outline" onClick={() => setShowRecognition(true)}>
              <IconZap size={14} /> 智能识别
            </Button>
            <Button variant="default" onClick={() => setShowCreate(true)}>
              <IconPlus size={14} /> 新建平台
            </Button>
          </>
        }
      />

      <div className="flex-1 flex min-h-0">
        {/* 左：平台列表 */}
        <div className="w-80 shrink-0 h-full border-r border-gh-border bg-gh-canvas flex flex-col">
          <div className="px-3 py-3 border-b border-gh-border">
            <div className="relative">
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索平台..."
                className="w-full bg-gh-canvas-inset border border-gh-border rounded-md pl-8 pr-3 py-1.5 text-sm text-gh-text placeholder:text-gh-text-secondary focus:outline-hidden focus:border-gh-accent"
              />
              <IconSearch
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gh-text-secondary"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            <AnimatePresence>
              {filtered.map((p) => (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <Card
                    data-selected={selectedPlatformId === p.id || undefined}
                    onClick={() => setSelectedPlatformId(p.id)}
                    className="block py-0 cursor-pointer hover:border-gh-text-muted data-[selected]:border-gh-accent data-[selected]:bg-gh-accent/5 p-3"
                  >
                    <div className="flex items-start gap-3">
                      <PlatformLogo name={p.name} />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-gh-text truncate">{p.name}</div>
                        <div className="text-xs text-gh-text-secondary mt-0.5">
                          {bindingCounts[p.id] || 0} 个邮箱绑定
                        </div>
                      </div>
                    </div>
                    <div
                      className="flex gap-1 mt-2 pt-2 border-t border-gh-border/60"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingId(p.id);
                          setEditName(p.name);
                        }}
                      >
                        <IconEdit size={12} /> 编辑
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => handleDelete(p.id)}>
                        <IconTrash size={12} /> 删除
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
            {filtered.length === 0 && (
              <div className="text-center py-12 text-sm text-gh-text-secondary">暂无平台</div>
            )}
          </div>
        </div>

        {/* 右：平台详情 */}
        <div className="flex-1 flex flex-col min-w-0 h-full">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-gh-text-secondary text-sm">
              <div className="text-center">
                <IconServer size={48} className="mx-auto mb-3 opacity-30" />
                <div>选择一个平台查看详情</div>
              </div>
            </div>
          ) : (
            <motion.div
              key={selected.id}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex-1 flex flex-col"
            >
              <div className="px-6 py-5 border-b border-gh-border bg-gradient-to-r from-gh-canvas-subtle to-gh-canvas">
                <div className="flex items-center gap-4">
                  <PlatformLogo
                    name={selected.name}
                    size="lg"
                    className="shadow-lg shadow-black/20"
                  />
                  <div>
                    <h2 className="text-xl font-bold text-gh-text">{selected.name}</h2>
                    <div className="text-sm text-gh-text-secondary mt-1">
                      {bindingCounts[selected.id] || 0} 个绑定
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-auto p-6">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <h3 className="text-sm font-semibold text-gh-text flex items-center gap-2">
                    <IconShield size={14} /> 绑定的邮箱
                  </h3>
                  <Button size="sm" variant="outline" onClick={() => setShowAddEmail(true)}>
                    <IconPlus size={12} /> 添加邮箱
                  </Button>
                </div>
                <div className="space-y-2">
                  {selectedBindings.length === 0 ? (
                    <div className="text-center py-12 text-sm text-gh-text-secondary">
                      暂无邮箱绑定到此平台
                      <div className="mt-2">
                        <Button size="sm" variant="ghost" onClick={() => setShowAddEmail(true)}>
                          <IconPlus size={12} /> 添加邮箱
                        </Button>
                      </div>
                    </div>
                  ) : (
                    selectedBindings.map((binding) => (
                      <div
                        key={binding.id}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gh-border bg-gh-canvas-subtle"
                      >
                        <div className="w-8 h-8 rounded-md bg-gh-accent/10 text-gh-accent flex items-center justify-center">
                          <IconLink size={14} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gh-text truncate">
                            {binding.email.address}
                          </div>
                          {(binding.notes || binding.email.label) && (
                            <div className="text-xs text-gh-text-secondary truncate">
                              {binding.notes || binding.email.label}
                            </div>
                          )}
                        </div>
                        <Badge variant="outline" style={tint("#3fb950")}>
                          已绑定
                        </Badge>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      <PlatformCreateModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={handleCreate}
        existingPlatforms={platforms}
      />

      <PlatformRecognitionModal
        open={showRecognition}
        onClose={() => setShowRecognition(false)}
        onAccepted={() => {
          void Promise.all([refreshEmails(), refreshPlatforms(), refreshBindingMap()]);
        }}
      />

      <PlatformEmailModal
        open={showAddEmail}
        onClose={() => setShowAddEmail(false)}
        emails={emails}
        platform={selected}
        onSubmit={handleAddEmailToPlatform}
      />

      {/* Edit */}
      <Dialog
        open={!!editingId}
        onOpenChange={(open) => {
          if (!open) {
            setEditingId(null);
            setEditName("");
          }
        }}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>编辑平台</DialogTitle>
          </DialogHeader>
          <div className="flex items-end gap-3">
            <PlatformLogo name={editName} />
            <div className="flex-1">
              <Field label="平台名称">
                <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
              </Field>
            </div>
          </div>
          <DialogFooter>
            {
              <>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditingId(null);
                    setEditName("");
                  }}
                >
                  取消
                </Button>
                <Button variant="default" onClick={handleUpdate}>
                  保存
                </Button>
              </>
            }
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

interface AddPlatformEmailPayload {
  usableEmailId: number | null;
  address: string;
  label: string;
  status: BindingStatus;
  notes: string;
}

const BINDING_STATUS_OPTIONS: Array<{ value: BindingStatus; label: string }> = [
  { value: "active", label: "正常使用中" },
  { value: "pending_verification", label: "待验证" },
  { value: "risk", label: "有风险" },
  { value: "disabled", label: "不可用" },
  { value: "archived", label: "已归档" },
];

const PlatformEmailModal: React.FC<{
  open: boolean;
  onClose: () => void;
  emails: UsableEmail[];
  platform: Platform | undefined;
  onSubmit: (payload: AddPlatformEmailPayload) => Promise<void>;
}> = ({ open, onClose, emails, platform, onSubmit }) => {
  const [usableEmailId, setUsableEmailId] = useState<number | "">("");
  const [address, setAddress] = useState("");
  const [label, setLabel] = useState("");
  const [status, setStatus] = useState<BindingStatus>("active");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setUsableEmailId("");
    setAddress("");
    setLabel("");
    setStatus("active");
    setNotes("");
  }, [open]);

  const canSubmit = Boolean(address.trim() || usableEmailId);

  const handleSubmit = async (): Promise<void> => {
    if (!canSubmit) return;
    setLoading(true);
    try {
      await onSubmit({
        usableEmailId: usableEmailId === "" ? null : usableEmailId,
        address,
        label,
        status,
        notes,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>添加邮箱到平台</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {platform && (
            <div className="flex items-center gap-2 rounded-md border border-gh-border bg-gh-canvas-inset px-3 py-2">
              <PlatformLogo name={platform.name} size="sm" />
              <div className="text-sm font-medium text-gh-text truncate">{platform.name}</div>
            </div>
          )}
          <OptionSelect
            id="platform-existing-email"
            label="已有邮箱"
            value={usableEmailId}
            onChange={(value) => setUsableEmailId(value ? Number(value) : "")}
            options={[
              { value: "", label: "不选择" },
              ...emails.map((email) => ({ value: email.id, label: email.address })),
            ]}
          />
          <Field label="新邮箱地址">
            <Input
              type="email"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              placeholder="owner+site@example.com"
            />
          </Field>
          <Field label="备注名称">
            <Input
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="GitHub login"
            />
          </Field>
          <OptionSelect
            id="platform-binding-status"
            label="绑定状态"
            value={status}
            onChange={(value) => setStatus(value as BindingStatus)}
            options={BINDING_STATUS_OPTIONS}
          />
          <div>
            <label className="text-xs font-medium text-gh-text-muted block mb-1.5">绑定备注</label>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              className="w-full bg-gh-canvas-inset border border-gh-border rounded-md px-3 py-2 text-sm text-gh-text placeholder:text-gh-text-secondary focus:outline-hidden focus:border-gh-accent resize-y"
            />
          </div>
        </div>
        <DialogFooter>
          {
            <>
              <Button variant="ghost" onClick={onClose}>
                取消
              </Button>
              <Button variant="default" onClick={handleSubmit} disabled={!canSubmit || loading}>
                {loading && <Spin size="sm" />}
                添加
              </Button>
            </>
          }
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
