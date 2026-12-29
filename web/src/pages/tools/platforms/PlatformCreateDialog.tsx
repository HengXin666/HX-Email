import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Platform } from "../../../types";
import { PlatformLogo } from "../../impl/PlatformLogo";
import { PRESET_PLATFORMS } from "../../impl/platform_catalog";

interface PlatformCreateDialogProps {
  open: boolean;
  existingPlatforms: Platform[];
  onClose: () => void;
  onCreate: (names: string[]) => Promise<void>;
}

/** 预设平台多选 + 自定义名称, 一次创建多个 */
export const PlatformCreateDialog: React.FC<PlatformCreateDialogProps> = ({
  open,
  existingPlatforms,
  onClose,
  onCreate,
}) => {
  const [platformName, setPlatformName] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const trimmedName = platformName.trim();

  const existingNames = useMemo(
    () => new Set(existingPlatforms.map((platform: Platform) => platform.name)),
    [existingPlatforms],
  );
  const isDuplicate = trimmedName.length > 0 && existingNames.has(trimmedName);
  const selectedPresets = PRESET_PLATFORMS.filter((preset) => selectedKeys.has(preset.key));
  const customNames = trimmedName && !isDuplicate ? [trimmedName] : [];
  const createNames = [...new Set([...selectedPresets.map((p) => p.name), ...customNames])];
  const canCreate = createNames.length > 0 && !isSaving;

  useEffect(() => {
    if (!open) {
      setPlatformName("");
      setSelectedKeys(new Set());
      setIsSaving(false);
    }
  }, [open]);

  const togglePreset = (key: string, checked: boolean): void => {
    setSelectedKeys((previous) => {
      const next = new Set(previous);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const handleCreate = async (): Promise<void> => {
    if (!canCreate) return;
    setIsSaving(true);
    try {
      await onCreate(createNames);
      toast.success(`已创建 ${createNames.length} 个平台`);
      setPlatformName("");
      setSelectedKeys(new Set());
      onClose();
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "平台创建失败");
    } finally {
      setIsSaving(false);
    }
  };

  const handleClose = (): void => {
    if (!isSaving) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>新建平台</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-2 text-xs font-medium text-muted-foreground">
              预选平台（可多选）
              {selectedPresets.length > 0 && (
                <span className="ml-1.5 text-brand">已选 {selectedPresets.length} 个</span>
              )}
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PRESET_PLATFORMS.map((preset) => {
                const isAdded = existingNames.has(preset.name);
                return (
                  <label
                    key={preset.key}
                    className="flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors duration-150 hover:bg-accent/60 has-[[data-state=checked]]:border-brand has-[[data-state=checked]]:bg-brand-soft has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
                  >
                    <Checkbox
                      checked={selectedKeys.has(preset.key)}
                      disabled={isAdded}
                      aria-label={preset.name}
                      onCheckedChange={(state) => togglePreset(preset.key, state === true)}
                    />
                    <PlatformLogo name={preset.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{preset.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {preset.description}
                      </span>
                    </span>
                    {isAdded && (
                      <Badge variant="outline" dot="success">
                        已添加
                      </Badge>
                    )}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Field label="自定义平台名称" error={isDuplicate ? "同名平台已存在" : undefined}>
            <Input
              value={platformName}
              onChange={(event) => setPlatformName(event.target.value)}
              placeholder="例如：OpenAI（可与上方多选同时创建）"
              autoFocus
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={handleClose} disabled={isSaving}>
            取消
          </Button>
          <Button onClick={() => void handleCreate()} disabled={!canCreate}>
            {isSaving && <Spin size="sm" />}
            创建{createNames.length > 1 ? ` (${createNames.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
