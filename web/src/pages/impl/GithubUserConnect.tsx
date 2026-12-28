import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { Checkbox } from "@hx/ui/ui/checkbox";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconGithub, IconRefresh } from "../../components/icons";
import type {
  GithubUserCheckResult,
  GithubUserReport,
  MessagingInstance,
} from "../../types/messaging";
import { errorText } from "../messaging/error_text";
import { GithubOutboundSettings } from "./GithubOutboundSettings";

const USER_KIND: string = "github_user";
const PLACEHOLDER_CLI: string = "/home/you/.local/bin/gh-agent";

const OBSERVE_SWITCHES: readonly { key: string; label: string }[] = [
  { key: "observe_issues", label: "新 issue 与关闭" },
  { key: "observe_pulls", label: "新 PR 与关闭" },
  { key: "observe_comments", label: "全部评论" },
  { key: "observe_ci", label: "CI 运行结果" },
];

const WRAPPER_EXAMPLE: string = [
  "cat > ~/.local/bin/gh-agent <<'SH'",
  "#!/bin/sh",
  'GH_CONFIG_DIR="$HOME/.config/gh-agent" exec gh "$@"',
  "SH",
  "chmod +x ~/.local/bin/gh-agent",
  "~/.local/bin/gh-agent auth login",
].join("\n");

function isOn(config: Record<string, string>, key: string): boolean {
  return ["1", "true", "on", "yes"].includes((config[key] ?? "").toLowerCase());
}

function ReportLine({ report }: { report: GithubUserReport }) {
  if (report.ok) {
    return (
      <div className="space-y-1 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant="outline" dot="success">
            已连接
          </Badge>
          <span className="font-mono text-foreground">{report.login}</span>
        </div>
        {report.missing_scopes.length > 0 && (
          <p className="text-destructive">缺少 scope: {report.missing_scopes.join(", ")}</p>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-1 text-xs" role="alert">
      <div className="flex items-center gap-2">
        <Badge variant="outline" dot="destructive">
          {report.code}
        </Badge>
        <span className="text-foreground">{report.message}</span>
      </div>
      {report.hint && <p className="text-muted-foreground">{report.hint}</p>}
    </div>
  );
}

/**
 * GitHub 用户账号 (gh CLI) 接入: 只填 CLI 绝对路径与仓库, 点「检查」由服务端运行 CLI 读出登录名;
 * token 只在用户自己的包装脚本里, 网页上没有任何 token 输入. 动作开关复用 App 的组件, 按平台取声明
 * 决策记录: .agents/notes/implemented/feature/2026-11-09-github-cli-account.md
 */
export function GithubUserConnect() {
  const [instance, setInstance] = useState<MessagingInstance | null>(null);
  const [cli, setCli] = useState<string>("");
  const [repository, setRepository] = useState<string>("");
  const [report, setReport] = useState<GithubUserReport | null>(null);
  const [busy, setBusy] = useState<string>("");

  useEffect(() => {
    let alive = true;
    api
      .listInstances()
      .then((items: MessagingInstance[]) => {
        const found = items.find((item: MessagingInstance) => item.kind === USER_KIND);
        if (!alive || !found) return;
        setInstance(found);
        setCli(found.config.cli ?? "");
        setRepository(found.config.repository ?? "");
      })
      .catch((error: unknown) => toast.error(errorText(error, "加载 GitHub 账号实例失败")));
    return () => {
      alive = false;
    };
  }, []);

  const check = useCallback(async (): Promise<void> => {
    setBusy("check");
    try {
      const result: GithubUserCheckResult = await api.githubUserSave({
        cli: cli.trim(),
        repository: repository.trim(),
        ...(instance ? { instance_id: instance.id } : {}),
      });
      setInstance(result.instance);
      setReport(result.report);
    } catch (error: unknown) {
      toast.error(errorText(error, "检查失败"));
    } finally {
      setBusy("");
    }
  }, [cli, instance, repository]);

  const toggleObserve = useCallback(
    async (key: string, enabled: boolean): Promise<void> => {
      if (!instance) return;
      setBusy(key);
      try {
        setInstance(await api.updateConfig(instance.id, { [key]: enabled ? "1" : "0" }));
      } catch (error: unknown) {
        toast.error(errorText(error, "保存开关失败"));
      } finally {
        setBusy("");
      }
    },
    [instance],
  );

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          <IconGithub size={16} className="text-brand" />
          GitHub 账号 (gh CLI)
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          以真人或专用账号身份收发: 读这个账号的 notifications, 以它的身份回帖.
          先在运行本服务的机器上为账号建一个 gh 包装脚本并在终端登录, 这里只填脚本路径,
          不需要也不接受 token.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        <CopyField
          aria-label="gh 包装脚本示例"
          value={WRAPPER_EXAMPLE}
          multiline
          maxHeight={240}
          variant="muted"
          size="sm"
          wrap="anywhere"
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="CLI 路径" htmlFor="gh-user-cli">
            <Input
              id="gh-user-cli"
              placeholder={PLACEHOLDER_CLI}
              value={cli}
              onChange={(event) => setCli(event.target.value)}
            />
          </Field>
          <Field label="仓库 (owner/name)" htmlFor="gh-user-repo">
            <Input
              id="gh-user-repo"
              placeholder="owner/name"
              value={repository}
              onChange={(event) => setRepository(event.target.value)}
            />
          </Field>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={!cli.trim() || !repository.trim() || busy === "check"}
          onClick={() => void check()}
        >
          {busy === "check" ? <Spin size="sm" /> : <IconRefresh size={14} />}
          检查
        </Button>
        {report && <ReportLine report={report} />}
        {instance && (
          <div className="space-y-4 pt-1">
            <fieldset>
              <legend className="mb-1.5 text-xs font-medium text-muted-foreground">入站范围</legend>
              <p className="mb-2 text-xs text-muted-foreground">
                全关时只收 notifications 里与本账号有关的 (被 @, 被请求 review, 被指派...).
              </p>
              <div className="space-y-2">
                {OBSERVE_SWITCHES.map((item) => (
                  <Field
                    key={item.key}
                    orientation="horizontal"
                    label={<span className="text-xs text-foreground">{item.label}</span>}
                  >
                    <Checkbox
                      checked={isOn(instance.config, item.key)}
                      disabled={busy !== ""}
                      onCheckedChange={(state) => void toggleObserve(item.key, state === true)}
                    />
                  </Field>
                ))}
              </div>
            </fieldset>
            <GithubOutboundSettings instance={instance} platform={USER_KIND} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
