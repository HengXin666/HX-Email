import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@hx/ui/ui/item";
import { Spin } from "@hx/ui/ui/spin";
import React, { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { IconSearch, IconZap } from "../../../components/icons";
import type { PlatformScanItem } from "../../../types";
import { errorText } from "./recognitionModel";

/** 扫描历史邮件发件人得出平台候选, 逐项或全部纳入平台 */
export const RecognitionScan: React.FC<{ onAccepted: () => void }> = ({ onAccepted }) => {
  const [scanning, setScanning] = useState(false);
  const [items, setItems] = useState<PlatformScanItem[]>([]);
  const [accepting, setAccepting] = useState<string | null>(null);

  const handleScan = async (): Promise<void> => {
    setScanning(true);
    try {
      const result = await api.scanPlatforms();
      setItems(result);
      if (result.length === 0) toast.info("未识别到平台（请先拉取邮件）");
    } catch (error: unknown) {
      toast.error(errorText(error, "识别失败"));
    } finally {
      setScanning(false);
    }
  };

  const handleAccept = async (item: PlatformScanItem): Promise<void> => {
    setAccepting(item.platform);
    try {
      const result = await api.acceptScan(item.platform, item.usable_email_ids);
      toast.success(
        `已纳入平台「${result.platform}」：新建 ${result.bindings_created} 条绑定` +
          (result.bindings_skipped > 0 ? `，跳过 ${result.bindings_skipped} 条重复` : ""),
      );
      onAccepted();
      setItems((current) => current.filter((entry) => entry.platform !== item.platform));
    } catch (error: unknown) {
      toast.error(errorText(error, "纳入平台失败"));
    } finally {
      setAccepting(null);
    }
  };

  const handleAcceptAll = async (): Promise<void> => {
    for (const item of [...items]) await handleAccept(item);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          扫描全部历史邮件的发件人，按规则/域名聚合出平台候选，确认后纳入平台目录并绑定对应邮箱
        </p>
        <div className="flex gap-2">
          {items.length > 0 && (
            <Button
              disabled={accepting !== null}
              size="sm"
              variant="outline"
              onClick={() => void handleAcceptAll()}
            >
              <IconZap size={12} /> 全部纳入平台
            </Button>
          )}
          <Button disabled={scanning} size="sm" onClick={() => void handleScan()}>
            {scanning ? <Spin size="sm" /> : <IconSearch size={12} />} 识别历史邮件
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <Empty size="compact">
          <EmptyDescription>
            {scanning ? "识别中..." : "点击「识别历史邮件」开始（不会自动创建平台，需逐项确认）"}
          </EmptyDescription>
        </Empty>
      ) : (
        <ItemGroup className="gap-2">
          {items.map((item) => (
            <Item key={item.platform} variant="outline" className="flex-wrap">
              <ItemContent>
                <ItemTitle className="flex-wrap gap-2">
                  {item.platform}
                  <Badge variant="outline" dot="warning">
                    {item.message_count} 封邮件 · {item.sender_count} 个发件人
                  </Badge>
                  <Badge variant="secondary">
                    来源：{item.source === "domain" ? "域名启发式" : item.source}
                  </Badge>
                </ItemTitle>
                <div className="mt-1 flex flex-wrap gap-1">
                  {item.senders.slice(0, 6).map((sender) => (
                    <Badge key={sender} variant="outline" className="font-mono font-normal">
                      {sender}
                    </Badge>
                  ))}
                  {item.senders.length > 6 && (
                    <span className="text-xs text-muted-foreground">
                      +{item.senders.length - 6} 更多
                    </span>
                  )}
                </div>
              </ItemContent>
              <ItemActions reveal="always">
                <Button
                  disabled={accepting === item.platform}
                  size="sm"
                  variant="outline"
                  onClick={() => void handleAccept(item)}
                >
                  {accepting === item.platform ? <Spin size="sm" /> : <IconZap size={12} />}{" "}
                  纳入平台
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
    </div>
  );
};
