import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import React, { useState } from "react";
import { IconClock } from "../../../components/icons";

interface TempMailCreateDialogProps {
  open: boolean;
  onClose: () => void;
  onCreate: (label: string) => Promise<boolean>;
}

export const TempMailCreateDialog: React.FC<TempMailCreateDialogProps> = ({
  open,
  onClose,
  onCreate,
}) => {
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async (): Promise<void> => {
    setSaving(true);
    try {
      if (await onCreate(label || "临时邮箱")) setLabel("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>创建临时邮箱</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Alert variant="info">
            <IconClock size={14} />
            <AlertDescription>邮箱地址将自动生成，也可指定自定义地址</AlertDescription>
          </Alert>
          <Field label="备注名称">
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="例如：GitHub 注册用"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button disabled={saving} onClick={() => void handleCreate()}>
            {saving && <Spin size="sm" />}
            创建
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
