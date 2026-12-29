import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@hx/ui/ui/item";
import { Skeleton } from "@hx/ui/ui/skeleton";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { IconKey } from "../../../components/icons";
import type { InvalidTokenCandidate } from "../../../types";
import { formatRelativeTime } from "../../../utils/time";

/** 疑似失效 Token 列表, 打开时加载 */
export const InvalidTokenDialog: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const [candidates, setCandidates] = useState<InvalidTokenCandidate[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setLoading(true);
    api
      .getInvalidTokenCandidates(200, 0)
      .then((res) => alive && setCandidates(res.candidates))
      .catch(
        (err: unknown) => alive && toast.error((err as { message?: string }).message || "加载失败"),
      )
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>疑似失效 Token 账户</DialogTitle>
        </DialogHeader>
        {loading ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : candidates.length === 0 ? (
          <Empty size="compact">
            <EmptyDescription>暂无疑似失效 Token</EmptyDescription>
          </Empty>
        ) : (
          <ItemGroup className="gap-2">
            {candidates.map((c) => (
              <Item key={c.account_id} variant="outline" className="items-start">
                <ItemMedia variant="icon" className="text-destructive">
                  <IconKey size={14} />
                </ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="font-mono">{c.email}</ItemTitle>
                  <ItemDescription>Account ID: {c.account_id}</ItemDescription>
                  {c.error_detail && (
                    <pre className="mt-1 whitespace-pre-wrap break-all rounded-md bg-destructive/5 p-2 font-mono text-xs text-destructive">
                      {c.error_detail}
                    </pre>
                  )}
                  <ItemDescription>
                    最后失败: {formatRelativeTime(c.last_failed_at)}
                  </ItemDescription>
                </ItemContent>
              </Item>
            ))}
          </ItemGroup>
        )}
      </DialogContent>
    </Dialog>
  );
};
