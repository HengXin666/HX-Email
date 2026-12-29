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
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { useEffect, useState } from "react";
import { useApp } from "../../../store/AppContext";
import type { Group } from "../../../types";

interface BulkGroupDialogProps {
  open: boolean;
  count: number;
  initialGroupId: number | "";
  loading: boolean;
  onClose: () => void;
  onConfirm: (groupId: number | null) => void;
}

export function BulkGroupDialog({
  open,
  count,
  initialGroupId,
  loading,
  onClose,
  onConfirm,
}: BulkGroupDialogProps): React.JSX.Element {
  const { groups } = useApp();
  const [groupId, setGroupId] = useState<number | "">(initialGroupId);

  useEffect(() => {
    if (open) setGroupId(initialGroupId);
  }, [open, initialGroupId]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>批量分组</DialogTitle>
          <DialogDescription>将选中的 {count} 个邮箱移动到目标分组。</DialogDescription>
        </DialogHeader>
        <Field label="目标分组">
          <OptionSelect<number | "">
            value={groupId}
            onValueChange={setGroupId}
            options={[
              { value: "", label: "无分组" },
              ...groups.map((g: Group) => ({ value: g.id, label: g.name })),
            ]}
          />
        </Field>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            取消
          </Button>
          <Button onClick={() => onConfirm(groupId || null)} disabled={count === 0 || loading}>
            {loading && <Spin size="sm" />}
            更新分组 ({count})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
