import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@hx/ui/ui/sheet";
import type React from "react";
import type { AuditLogEntry } from "../../../types";
import { formatDateTimeFull } from "../../../utils/time";
import { DetailGrid } from "../shared/DetailGrid";
import { ActionBadge } from "./auditColumns";

export const AuditDetailSheet: React.FC<{
  log: AuditLogEntry | undefined;
  onClose: () => void;
}> = ({ log, onClose }) => (
  <Sheet open={!!log} onOpenChange={(open) => !open && onClose()}>
    <SheetContent side="right" className="w-full sm:max-w-md">
      <SheetHeader>
        <SheetTitle>审计记录 #{log?.id}</SheetTitle>
        <SheetDescription>{log ? formatDateTimeFull(log.created_at) : ""}</SheetDescription>
      </SheetHeader>
      {log && (
        <div className="px-4">
          <DetailGrid
            items={[
              { label: "操作", value: <ActionBadge action={log.action} /> },
              { label: "资源类型", value: log.resource_type },
              { label: "资源 ID", value: log.resource_id ?? "--" },
              { label: "用户 ID", value: log.user_id ?? "--" },
              { label: "IP 地址", value: log.ip_address || "--", mono: true },
              { label: "时间", value: formatDateTimeFull(log.created_at) },
              { label: "详情", value: log.detail || "--", wide: true },
            ]}
          />
        </div>
      )}
    </SheetContent>
  </Sheet>
);
