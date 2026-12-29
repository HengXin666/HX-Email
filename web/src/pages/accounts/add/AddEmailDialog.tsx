import { Button } from "@hx/ui/ui/button";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Spin } from "@hx/ui/ui/spin";
import { Textarea } from "@hx/ui/ui/textarea";
import { useEffect, useState } from "react";
import { useApp } from "../../../store/AppContext";
import type { Group } from "../../../types";
import { GoogleOAuthCreatePath } from "../../impl/GoogleOAuthCreatePath";
import { IMPORT_PROVIDER_OPTIONS } from "../constants";
import { ImportProgressPanel, ImportResultPanel } from "./ImportStatus";
import { useImportJob } from "./useImportJob";

type GmailMethod = "oauth" | "app-password";

const GMAIL_METHOD_OPTIONS = [
  { value: "oauth", label: "Google 一键授权（OAuth）" },
  { value: "app-password", label: "应用专用密码（IMAP，免 OAuth 配置）" },
];

function credentialFormat(provider: string): { placeholder: string; hint: string } {
  if (provider === "outlook") {
    return {
      placeholder: "邮箱----密码----client_id----refresh_token",
      hint: "Outlook 格式：邮箱----密码----client_id----refresh_token",
    };
  }
  if (provider === "gmail") {
    return {
      placeholder: "邮箱----16位应用专用密码（如 abcd efgh ijkl mnop）",
      hint: "格式：邮箱----16位应用专用密码，每行一个；密码可带空格，系统自动兼容",
    };
  }
  return { placeholder: "邮箱----IMAP授权码/应用密码", hint: "格式：邮箱----IMAP授权码/应用密码" };
}

interface AddEmailDialogProps {
  open: boolean;
  onClose: () => void;
  defaultGroupId: number | null;
  onPoolChanged?: () => void | Promise<void>;
}

export function AddEmailDialog({
  open,
  onClose,
  defaultGroupId,
  onPoolChanged,
}: AddEmailDialogProps): React.JSX.Element {
  const { refreshAccounts, refreshEmails, groups } = useApp();
  const [groupId, setGroupId] = useState<number | "">("");
  const [provider, setProvider] = useState("outlook");
  const [gmailMethod, setGmailMethod] = useState<GmailMethod>("oauth");
  const [customImapHost, setCustomImapHost] = useState("");
  const [customImapPort, setCustomImapPort] = useState("993");
  const [credentialText, setCredentialText] = useState("");
  const [addToPool, setAddToPool] = useState(false);
  const job = useImportJob(onPoolChanged);
  const { setResult } = job;

  useEffect(() => {
    if (!open) return;
    setGroupId(defaultGroupId ?? "");
    setResult(null);
  }, [open, defaultGroupId, setResult]);

  const handleClose = (): void => {
    setGroupId("");
    setProvider("outlook");
    setGmailMethod("oauth");
    setCustomImapHost("");
    setCustomImapPort("993");
    setCredentialText("");
    setAddToPool(false);
    setResult(null);
    onClose();
  };

  const isGmail: boolean = provider === "gmail";
  const isGmailOAuth: boolean = isGmail && gmailMethod === "oauth";
  const hasResult: boolean = job.result !== null;
  const lineCount: number = credentialText
    .split("\n")
    .filter((line: string) => line.trim() && !line.trim().startsWith("#")).length;
  const format = credentialFormat(provider);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl"
        aria-describedby={undefined}
      >
        <DialogHeader>
          <DialogTitle>凭证导入</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {job.result && <ImportResultPanel result={job.result} />}
          {job.loading && !hasResult && (
            <ImportProgressPanel
              lineCount={lineCount}
              elapsed={job.elapsed}
              progress={job.progress}
            />
          )}
          <Field label="分组">
            <OptionSelect<number | "">
              value={groupId}
              onValueChange={setGroupId}
              options={[
                { value: "", label: "无分组" },
                ...groups.map((g: Group) => ({ value: g.id, label: g.name })),
              ]}
            />
          </Field>
          <Field label="服务商">
            <OptionSelect
              value={provider}
              onValueChange={(value) => {
                setProvider(value);
                setResult(null);
              }}
              options={IMPORT_PROVIDER_OPTIONS}
            />
          </Field>
          {isGmail && (
            <Field label="Gmail 接入方式">
              <OptionSelect
                value={gmailMethod}
                onValueChange={(value) => setGmailMethod(value as GmailMethod)}
                options={GMAIL_METHOD_OPTIONS}
              />
            </Field>
          )}
          {isGmail && gmailMethod === "app-password" && (
            <div className="space-y-1.5 rounded-md border bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
              <p>
                应用专用密码（16 位）走 IMAP 直连，不需要配置 Google Cloud OAuth； 只要不在 Google
                后台撤销，凭证不会像 OAuth Token 那样自动过期。
              </p>
              <p>
                生成位置：Google 账号 → 安全 → 两步验证 → 应用专用密码（需先开启两步验证）。
                密码显示形如 <code className="font-mono text-foreground">abcd efgh ijkl mnop</code>
                ，粘贴时无需手动去空格，系统会自动兼容。
              </p>
            </div>
          )}
          {isGmailOAuth && (
            <GoogleOAuthCreatePath
              groupId={groupId || null}
              onChanged={async () => {
                await Promise.all([refreshAccounts(), refreshEmails()]);
              }}
            />
          )}
          {provider === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="IMAP 主机">
                <Input
                  value={customImapHost}
                  onChange={(e) => setCustomImapHost(e.target.value)}
                  placeholder="imap.example.com"
                />
              </Field>
              <Field label="IMAP 端口">
                <Input
                  type="number"
                  value={customImapPort}
                  onChange={(e) => setCustomImapPort(e.target.value)}
                />
              </Field>
            </div>
          )}
          {!isGmailOAuth && (
            <>
              <Field label="凭证信息（每行一个账户）" description={format.hint}>
                <Textarea
                  value={credentialText}
                  onChange={(e) => setCredentialText(e.target.value)}
                  className="min-h-40 font-mono"
                  placeholder={format.placeholder}
                />
              </Field>
              <Field orientation="horizontal" label="导入到邮箱池">
                <Checkbox
                  checked={addToPool}
                  onCheckedChange={(state) => setAddToPool(state === true)}
                />
              </Field>
            </>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={handleClose}>
            {hasResult ? "关闭" : "取消"}
          </Button>
          {!isGmailOAuth && (
            <Button
              onClick={() =>
                void job.start({
                  text: credentialText,
                  provider,
                  groupId: groupId || null,
                  addToPool,
                  customImapHost,
                  customImapPort,
                })
              }
              disabled={job.loading}
            >
              {job.loading && <Spin size="sm" />}
              {job.loading ? "导入中…" : hasResult ? "继续导入" : "导入"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
