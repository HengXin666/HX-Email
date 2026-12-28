import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { useApp } from "../../../store/AppContext";
import { GROUP_COLORS } from "../constants";
import { errorMessage } from "../model/errors";
import { GroupFormFields, type GroupFormValue } from "./GroupFormFields";

interface CreateGroupDialogProps {
  open: boolean;
  onClose: () => void;
}

const EMPTY_FORM: GroupFormValue = {
  name: "",
  color: GROUP_COLORS[0] ?? "",
  proxy: "",
  provider: "",
  polling: true,
  notify: true,
};

export function CreateGroupDialog({ open, onClose }: CreateGroupDialogProps): React.JSX.Element {
  const { createGroup, user } = useApp();
  const [form, setForm] = useState<GroupFormValue>(EMPTY_FORM);
  // 默认选项: 管理员读系统设置, 普通用户用默认勾选/空代理
  const defaultsRef = useRef({ notify: true, polling: true, proxy: "" });

  useEffect(() => {
    if (!user?.is_admin) return;
    api
      .getSettings()
      .then((settings) => {
        defaultsRef.current = {
          notify: settings.group_default_notify_enabled !== "false",
          polling: settings.group_default_polling_enabled !== "false",
          proxy: settings.group_default_proxy_url || "",
        };
      })
      .catch(() => {
        /* 保留默认值 */
      });
  }, [user?.is_admin]);

  useEffect(() => {
    if (open) setForm({ ...EMPTY_FORM, ...defaultsRef.current });
  }, [open]);

  const handleCreate = async (): Promise<void> => {
    const name: string = form.name.trim();
    if (!name) return;
    try {
      await createGroup(name, form.color, form.proxy, form.notify, form.polling, form.provider);
      toast.success("分组已创建");
      onClose();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>创建分组</DialogTitle>
        </DialogHeader>
        <GroupFormFields
          value={form}
          onChange={(patch) => setForm((current) => ({ ...current, ...patch }))}
          namePlaceholder="例如：工作"
        />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleCreate()}>创建</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
