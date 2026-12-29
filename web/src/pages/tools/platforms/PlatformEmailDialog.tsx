import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import React, { useEffect, useState } from "react";
import type { BindingStatus, Platform, UsableEmail } from "../../../types";
import { PlatformLogo } from "../../impl/PlatformLogo";

export interface AddPlatformEmailPayload {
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

interface PlatformEmailDialogProps {
  open: boolean;
  onClose: () => void;
  emails: UsableEmail[];
  platform: Platform | undefined;
  onSubmit: (payload: AddPlatformEmailPayload) => Promise<void>;
}

/** 选已有邮箱或新建一个地址, 绑定到当前平台 */
export const PlatformEmailDialog: React.FC<PlatformEmailDialogProps> = ({
  open,
  onClose,
  emails,
  platform,
  onSubmit,
}) => {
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
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>添加邮箱到平台</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {platform && (
            <div className="flex items-center gap-2 rounded-md border bg-muted px-3 py-2">
              <PlatformLogo name={platform.name} size="sm" />
              <div className="truncate text-sm font-medium">{platform.name}</div>
            </div>
          )}
          <Field label="已有邮箱" htmlFor="platform-existing-email">
            <OptionSelect<number | "">
              id="platform-existing-email"
              value={usableEmailId}
              onValueChange={setUsableEmailId}
              options={[
                { value: "", label: "不选择" },
                ...emails.map((email) => ({ value: email.id, label: email.address })),
              ]}
            />
          </Field>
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
          <Field label="绑定状态" htmlFor="platform-binding-status">
            <OptionSelect
              id="platform-binding-status"
              value={status}
              onValueChange={setStatus}
              options={BINDING_STATUS_OPTIONS}
            />
          </Field>
          <Field label="绑定备注">
            <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            取消
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={!canSubmit || loading}>
            {loading && <Spin size="sm" />}
            添加
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
