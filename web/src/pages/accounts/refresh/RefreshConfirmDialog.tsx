import { Button } from "@hx/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@hx/ui/ui/dialog";
import { Empty, EmptyMedia, EmptyTitle } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@hx/ui/ui/table";
import { IconMail } from "../../../components/icons";

export type RefreshMode = "all" | "failed";

export interface RefreshPreviewItem {
  id: number;
  email: string;
  provider?: string;
  status?: string;
  last_error?: string;
}

const COPY: Record<RefreshMode, { title: string; description: string; empty: string }> = {
  all: {
    title: "刷新全部账户",
    description: "以下活跃账户将被刷新 Token，此操作可能需要较长时间。",
    empty: "没有需要刷新的账户",
  },
  failed: {
    title: "刷新失败账户",
    description: "以下上次刷新失败的账户将被重新刷新。",
    empty: "没有刷新失败的账户",
  },
};

interface RefreshConfirmDialogProps {
  mode: RefreshMode | null;
  accounts: RefreshPreviewItem[];
  loading: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function RefreshConfirmDialog({
  mode,
  accounts,
  loading,
  onConfirm,
  onCancel,
}: RefreshConfirmDialogProps): React.JSX.Element {
  const copy = COPY[mode ?? "all"];
  return (
    <Dialog open={mode !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div
            className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"
            role="status"
          >
            <Spin />
            正在获取账户列表…
          </div>
        ) : accounts.length === 0 ? (
          <Empty size="compact">
            <EmptyMedia variant="icon" tone="muted">
              <IconMail size={24} />
            </EmptyMedia>
            <EmptyTitle as="p">{copy.empty}</EmptyTitle>
          </Empty>
        ) : (
          <div className="space-y-2">
            <div className="px-1 text-xs text-muted-foreground">
              共 <span className="font-semibold text-foreground">{accounts.length}</span>{" "}
              个账户待刷新
            </div>
            <div className="max-h-64 overflow-y-auto rounded-lg border">
              <Table>
                <TableHeader className="sticky top-0 bg-card">
                  <TableRow>
                    <TableHead>邮箱</TableHead>
                    <TableHead className="w-16">服务商</TableHead>
                    {mode === "failed" && <TableHead>上次错误</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((a: RefreshPreviewItem) => (
                    <TableRow key={`${a.id}-${a.email}`}>
                      <TableCell className="max-w-56 truncate font-mono text-xs">
                        {a.email}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {a.provider || "—"}
                      </TableCell>
                      {mode === "failed" && (
                        <TableCell
                          className="max-w-48 truncate text-xs text-destructive"
                          title={a.last_error}
                        >
                          {a.last_error || "—"}
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="ghost" onClick={onCancel} disabled={loading}>
            取消
          </Button>
          <Button onClick={onConfirm} disabled={loading || accounts.length === 0}>
            {loading && <Spin size="sm" />}
            确认刷新 ({accounts.length})
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
