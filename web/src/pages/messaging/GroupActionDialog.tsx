import { Button } from "@hx/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import type { MessagingGroup } from "../../types";
import { errorText } from "./error_text";

export type GroupAction = "kick" | "ban";

// 沿用原有约定: 禁言固定 10 秒
const BAN_SECONDS = 10;

interface Props {
  instanceId: number;
  target: { group: MessagingGroup; kind: GroupAction } | null;
  onClose: () => void;
}

/** 踢人 / 禁言: 输入 QQ 号后调用群动作 */
export const GroupActionDialog: React.FC<Props> = ({ instanceId, target, onClose }) => {
  const [memberId, setMemberId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (target) setMemberId("");
  }, [target]);

  const submit = async () => {
    if (!target || !memberId.trim()) return;
    setBusy(true);
    try {
      await api.groupAction(instanceId, target.group.group_id, {
        action: target.kind,
        member_id: memberId.trim(),
        duration_seconds: target.kind === "ban" ? BAN_SECONDS : 0,
      });
      toast.success("操作成功");
      onClose();
    } catch (error: unknown) {
      toast.error(errorText(error, "操作失败"));
    } finally {
      setBusy(false);
    }
  };

  const kick = target?.kind === "kick";
  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{kick ? "踢出群成员" : "禁言群成员"}</DialogTitle>
            <DialogDescription>
              {kick
                ? `输入要踢出群 ${target?.group.name ?? ""} 的 QQ 号`
                : "输入要禁言（分钟）的 QQ 号"}
            </DialogDescription>
          </DialogHeader>
          <Field label="QQ 号">
            <Input
              autoFocus
              inputMode="numeric"
              value={memberId}
              onChange={(event) => setMemberId(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              取消
            </Button>
            <Button
              type="submit"
              variant={kick ? "destructive" : "default"}
              disabled={busy || !memberId.trim()}
            >
              {busy && <Spin size="sm" />}
              {kick ? "踢出" : "禁言"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
