import { Alert, AlertDescription, AlertTitle } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hx/ui/ui/card";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api/client";
import { IconAlertTriangle, IconCheck, IconMail, IconRefresh } from "../components/icons";
import { useApp } from "../store/AppContext";
import type { SendDebugEmailResult, UsableEmail } from "../types";
import { ToolPage } from "./tools/shared/ToolPage";

const DEFAULT_SUBJECT = "HX-Email debug email";
const DEFAULT_BODY = "This is a debug email sent by HX-Email.";
function emailOptionLabel(email: UsableEmail): string {
  const state: string = email.status === "active" ? "可用" : "停用";
  const source: string = email.email_account_id ? "账号凭据" : "无账号凭据";
  return `${email.address} · ${state} · ${source}`;
}

export const SendMail: React.FC = () => {
  const { emails, refreshEmails } = useApp();

  const [selectedEmailId, setSelectedEmailId] = useState<string>("");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendDebugEmailResult | null>(null);

  useEffect(() => {
    void refreshEmails();
  }, [refreshEmails]);

  const sourceEmails = useMemo(
    () =>
      emails
        .filter((email: UsableEmail) => email.status !== "archived")
        .sort((a: UsableEmail, b: UsableEmail) => a.address.localeCompare(b.address)),
    [emails],
  );

  useEffect(() => {
    if (!selectedEmailId && sourceEmails.length > 0) {
      setSelectedEmailId(String(sourceEmails[0].id));
    }
  }, [selectedEmailId, sourceEmails]);

  const selectedEmail = sourceEmails.find(
    (email: UsableEmail) => String(email.id) === selectedEmailId,
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!selectedEmail) {
      toast.error("请选择发件来源");
      return;
    }
    const sendRecipient: string = recipient.trim() || selectedEmail.address;
    setSending(true);
    setResult(null);
    try {
      const response: SendDebugEmailResult = await api.sendDebugEmail(selectedEmail.id, {
        recipient: sendRecipient,
        subject: subject.trim(),
        body: body.trim(),
      });
      setResult(response);
      toast[response.success ? "success" : "error"](
        response.success ? "邮件已发送" : "发送失败，已返回处理建议",
      );
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "发送邮件失败");
    } finally {
      setSending(false);
    }
  };

  return (
    <ToolPage title="发送邮件" subtitle="使用可用邮箱关联账号发送调试邮件">
      <div className="mx-auto flex max-w-4xl flex-col gap-5">
        <Card>
          <CardHeader>
            <CardTitle>调试邮件</CardTitle>
            <CardDescription>发信凭据来自所选可用邮箱关联的邮箱账号。</CardDescription>
            <CardAction>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refreshEmails()}
              >
                <IconRefresh size={13} /> 刷新
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="发件来源">
                <OptionSelect
                  value={selectedEmailId}
                  onValueChange={setSelectedEmailId}
                  options={sourceEmails.map((email: UsableEmail) => ({
                    value: String(email.id),
                    label: emailOptionLabel(email),
                  }))}
                />
              </Field>
              <Field label="收件人" htmlFor="send-mail-recipient">
                <Input
                  id="send-mail-recipient"
                  value={recipient}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                    setRecipient(event.target.value);
                  }}
                  placeholder={selectedEmail?.address ?? "receiver@example.com"}
                />
              </Field>
              <Field label="主题">
                <Input
                  value={subject}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                    setSubject(event.target.value)
                  }
                />
              </Field>
              <Field label="正文" htmlFor="send-mail-body">
                <Textarea
                  id="send-mail-body"
                  value={body}
                  onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
                    setBody(event.target.value)
                  }
                  rows={8}
                />
              </Field>
              <div className="flex justify-end">
                <Button disabled={sending} type="submit" variant="default">
                  {sending ? <Spin size="sm" /> : <IconMail size={14} />} 发送
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {result && (
          <Alert variant={result.success ? "success" : "destructive"}>
            {result.success ? <IconCheck size={16} /> : <IconAlertTriangle size={16} />}
            <AlertTitle>{result.success ? "发送成功" : "发送失败"}</AlertTitle>
            <AlertDescription>
              <p>{result.message}</p>
              <div className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                <span>发件人：{result.from_address || "-"}</span>
                <span>SMTP：{result.smtp_host || "-"}</span>
                <span>端口：{result.smtp_port ?? "-"}</span>
                <span>状态：{result.code}</span>
              </div>
              {result.actions.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  {result.actions.map((action: string) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              )}
            </AlertDescription>
          </Alert>
        )}
      </div>
    </ToolPage>
  );
};
