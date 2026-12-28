import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Spin } from "@hx/ui/ui/spin";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import type { Group } from "../../../types";
import { GROUP_COLORS } from "../constants";
import { errorMessage } from "../model/errors";
import { GroupFormFields, type GroupFormValue } from "./GroupFormFields";

interface EditGroupDialogProps {
  /** 挂载时取一次表单初值; 调用方用 key 区分编辑目标 */
  group: Group | undefined;
  onClose: () => void;
}

interface ProxyTestResult {
  success: boolean;
  message: string;
}

function toForm(group: Group | undefined): GroupFormValue {
  return {
    name: group?.name || "",
    color: group?.color || GROUP_COLORS[0] || "",
    proxy: group?.proxy_url || "",
    provider: group?.allowed_provider || "",
    polling: group?.polling_enabled !== false,
    notify: group?.notify_enabled !== false,
  };
}

export function EditGroupDialog({ group, onClose }: EditGroupDialogProps): React.JSX.Element {
  const { updateGroup, deleteGroup, refreshGroups } = useApp();
  const [form, setForm] = useState<GroupFormValue>(() => toForm(group));
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [testLoading, setTestLoading] = useState(false);
  const [testResult, setTestResult] = useState<ProxyTestResult | null>(null);

  const patch = (next: Partial<GroupFormValue>): void => {
    if (next.proxy !== undefined) setTestResult(null);
    setForm((current) => ({ ...current, ...next }));
  };

  const handleSave = async (): Promise<void> => {
    if (!group || !form.name.trim()) return;
    try {
      await updateGroup(
        group.id,
        form.name.trim(),
        form.color,
        form.proxy,
        form.notify,
        form.polling,
        form.provider,
      );
      toast.success("分组已更新");
      onClose();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    }
  };

  const handleDelete = async (): Promise<void> => {
    if (!group) return;
    try {
      await deleteGroup(group.id);
      toast.success("分组已删除");
      onClose();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setShowDeleteConfirm(false);
    }
  };

  // 轮询/通知开关即时生效, 失败回滚
  const toggleNow = async (
    key: "notify" | "polling",
    value: boolean,
    call: (id: number, value: boolean) => Promise<unknown>,
    messages: [string, string],
  ): Promise<void> => {
    if (!group) return;
    patch({ [key]: value });
    try {
      await call(group.id, value);
      await refreshGroups();
      toast.success(value ? messages[0] : messages[1]);
    } catch (err: unknown) {
      patch({ [key]: !value });
      toast.error(errorMessage(err, "更新分组失败"));
    }
  };

  const handleTestProxy = async (): Promise<void> => {
    if (!form.proxy.trim()) return;
    setTestLoading(true);
    setTestResult(null);
    try {
      const res = await api.testProxy(form.proxy.trim());
      setTestResult({ success: res.success, message: res.message });
    } catch (err: unknown) {
      setTestResult({ success: false, message: errorMessage(err) });
    } finally {
      setTestLoading(false);
    }
  };

  return (
    <>
      <Dialog open={!!group} onOpenChange={(next) => !next && onClose()}>
        <DialogContent
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
          aria-describedby={undefined}
        >
          <DialogHeader>
            <DialogTitle>编辑分组</DialogTitle>
          </DialogHeader>
          <GroupFormFields
            value={form}
            onChange={patch}
            onPollingChange={(value) =>
              void toggleNow("polling", value, api.toggleGroupPolling, [
                "该分组已加入自动轮询",
                "该分组已暂停自动轮询",
              ])
            }
            onNotifyChange={(value) =>
              void toggleNow("notify", value, api.toggleGroupNotify, [
                "该分组的通知与转发已开启",
                "该分组的通知与转发已暂停",
              ])
            }
            proxyAction={
              <Button
                variant="outline"
                onClick={() => void handleTestProxy()}
                disabled={!form.proxy.trim() || testLoading}
              >
                {testLoading && <Spin size="sm" />}
                测试
              </Button>
            }
            proxyHint={
              testResult && (
                <span className={testResult.success ? "text-success" : "text-destructive"}>
                  {testResult.message}
                </span>
              )
            }
          />
          <DialogFooter>
            <Button
              variant="destructive"
              className="sm:mr-auto"
              onClick={() => setShowDeleteConfirm(true)}
            >
              删除
            </Button>
            <Button variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button onClick={() => void handleSave()}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={showDeleteConfirm}
        title="删除分组"
        tone="destructive"
        description={`确定删除分组「${group?.name || ""}」吗？此操作不可撤销。`}
        confirmLabel="删除"
        onConfirm={handleDelete}
        onOpenChange={(next) => !next && setShowDeleteConfirm(false)}
      />
    </>
  );
}
