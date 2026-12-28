import { Card, CardContent } from "@hx/ui/ui/card";
import type React from "react";
import { IconMail } from "../../../components/icons";
import type { TempMessage } from "../../../types";
import { looksLikeHtml, sanitizeHtml } from "../../../utils/html";

/** 一封临时邮件: HTML 先净化再渲染 */
export const TempMessageCard: React.FC<{ message: TempMessage }> = ({ message }) => {
  const html: string = message.html || (looksLikeHtml(message.text) ? message.text : "");
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex items-start gap-3 p-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-info/10 text-info">
          <IconMail size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="mb-0.5 flex items-center justify-between gap-2">
            <div className="truncate text-sm font-medium">{message.subject}</div>
            {message.received_at && (
              <span className="whitespace-nowrap text-xs text-muted-foreground">
                {message.received_at}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-muted-foreground">{message.from_address}</div>
          <div className="mt-2 max-h-96 overflow-y-auto break-words rounded-md bg-muted p-3 text-sm">
            {html ? (
              <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />
            ) : (
              <div className="whitespace-pre-wrap font-mono text-xs">
                {message.text || "(无正文)"}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
