import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import React, { useEffect, useState } from "react";
import type { Platform } from "../../../types";
import { PlatformLogo } from "../../impl/PlatformLogo";

interface PlatformEditDialogProps {
  platform: Platform | null;
  onClose: () => void;
  onSave: (id: number, name: string) => Promise<boolean>;
}

export const PlatformEditDialog: React.FC<PlatformEditDialogProps> = ({
  platform,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState("");

  useEffect(() => {
    setName(platform?.name ?? "");
  }, [platform]);

  const handleSave = async (): Promise<void> => {
    if (!platform || !name.trim()) return;
    if (await onSave(platform.id, name.trim())) onClose();
  };

  return (
    <Dialog open={!!platform} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>编辑平台</DialogTitle>
        </DialogHeader>
        <div className="flex items-end gap-3">
          <PlatformLogo name={name} />
          <Field label="平台名称" className="flex-1">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleSave()}>保存</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
