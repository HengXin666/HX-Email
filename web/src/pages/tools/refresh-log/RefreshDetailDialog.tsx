import { Alert, AlertDescription, AlertTitle } from "@hx/ui/ui/alert";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import type React from "react";
import { IconAlertTriangle } from "../../../components/icons";
import type { RefreshLog } from "../../../types";
import { formatRelativeTime } from "../../../utils/time";
import { DetailGrid } from "../shared/DetailGrid";
import { RefreshStatusBadge } from "./refreshColumns";

export const RefreshDetailDialog: React.FC<{
  log: RefreshLog | undefined;
  onClose: () => void;
}> = ({ log, onClose }) => (
  <Dialog open={!!log} onOpenChange={(open) => !open && onClose()}>
    <DialogContent
      className="max-h-[calc(100vh-2rem)] overflow-y-auto"
      aria-describedby={undefined}
    >
      <DialogHeader>
        <DialogTitle>{log?.status === "failed" ? "刷新失败详情" : "刷新详情"}</DialogTitle>
      </DialogHeader>
      {log && (
        <div className="space-y-4">
          <DetailGrid
            items={[
              { label: "邮箱地址", value: log.email, mono: true, wide: true },
              { label: "状态", value: <RefreshStatusBadge status={log.status} /> },
              {
                label: log.status === "failed" ? "失败原因" : "消息",
                value: log.message || (log.status === "failed" ? "未知错误" : "—"),
              },
              { label: "开始", value: formatRelativeTime(log.started_at) },
              { label: "结束", value: formatRelativeTime(log.completed_at) },
            ]}
          />
          {log.error_detail && (
            <Alert variant="destructive">
              <IconAlertTriangle size={14} />
              <AlertTitle>错误详情</AlertTitle>
              <AlertDescription>
                <pre className="whitespace-pre-wrap break-all font-mono text-xs">
                  {log.error_detail}
                </pre>
              </AlertDescription>
            </Alert>
          )}
        </div>
      )}
    </DialogContent>
  </Dialog>
);
