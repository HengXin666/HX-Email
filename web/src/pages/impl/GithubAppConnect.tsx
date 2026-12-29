import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hx/ui/ui/card";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@hx/ui/ui/item";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconCheck, IconGithub, IconLink, IconRefresh } from "../../components/icons";
import type {
  GithubInstallation,
  GithubManifestStart,
  GithubVerifyResult,
  MessagingInstance,
} from "../../types/messaging";
import { errorText } from "../messaging/error_text";
import { GithubOutboundSettings } from "./GithubOutboundSettings";

const GITHUB_KIND: string = "github";
const CALLBACK_KEYS: readonly string[] = ["connected", "slug", "error"];

const ERROR_MESSAGES: Record<string, string> = {
  invalid_state: "授权链接已过期或已被使用, 请重新点一次「用 GitHub 一键创建」",
  conversion_failed: "GitHub 没有返回 App 凭据, 请重新创建",
  conversion_incomplete: "GitHub 返回的 App 凭据不完整, 请重新创建",
  encryption_unavailable: "服务端未配置加密密钥, 无法安全保存 App 私钥, 请先联系管理员配置",
  save_failed: "App 已在 GitHub 创建, 但保存到本服务失败, 请重试",
  missing_code_or_state: "GitHub 回跳缺少必要参数, 请重新创建",
};

type BusyKey = "" | "start" | "verify" | `attach-${number}`;

interface CallbackParams {
  connected: boolean;
  slug: string;
  error: string;
}

export function describeGithubError(reason: string): string {
  return ERROR_MESSAGES[reason] ?? `GitHub App 接入失败 (${reason})`;
}

/** Full-page form POST: GitHub must show its own confirmation page, so fetch cannot do this. */
function submitManifest(start: GithubManifestStart): void {
  const form: HTMLFormElement = document.createElement("form");
  form.method = "post";
  form.action = start.action;
  form.style.display = "none";
  const add = (name: string, value: string): void => {
    const input: HTMLInputElement = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  };
  add("manifest", JSON.stringify(start.manifest));
  add("state", start.state);
  document.body.appendChild(form);
  form.submit();
}

function readCallbackParams(params: URLSearchParams): CallbackParams {
  return {
    connected: params.get("connected") === "1",
    slug: params.get("slug") ?? "",
    error: params.get("error") ?? "",
  };
}

const FlagRow: React.FC<{ label: string; ok: boolean }> = ({ label, ok }) => (
  <div className="flex items-center justify-between text-xs">
    <dt className="text-muted-foreground">{label}</dt>
    <dd>
      <Badge variant="outline" dot={ok ? "success" : "destructive"}>
        {ok ? "已配置" : "未配置"}
      </Badge>
    </dd>
  </div>
);

/**
 * GitHub App 一键接入: 管理员点按钮后整页 POST manifest 到 GitHub, 在 GitHub 上确认创建,
 * 回跳 /messaging 后验证 App 并把某个 installation 绑定到本服务的 GitHub 实例.
 * manifest 必须整页表单提交, 不能 fetch: 用户要在 GitHub 页面上确认创建.
 *
 * 决策记录: .agents/notes/implemented/feature/2026-11-03-github-app-manifest-flow.md
 */
export function GithubAppConnect() {
  const [instanceId, setInstanceId] = useState<number | null>(null);
  const [githubInstance, setGithubInstance] = useState<MessagingInstance | null>(null);
  const [result, setResult] = useState<GithubVerifyResult | null>(null);
  const [attachedId, setAttachedId] = useState<number | null>(null);
  const [busy, setBusy] = useState<BusyKey>("");
  const [loading, setLoading] = useState<boolean>(true);
  const callbackHandledRef = useRef<boolean>(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const verify = useCallback(async (id: number, silent: boolean): Promise<void> => {
    setBusy("verify");
    try {
      const verified: GithubVerifyResult = await api.githubVerify(id);
      setResult(verified);
      if (!silent) {
        toast[verified.verified ? "success" : "error"](
          verified.verified
            ? "连接正常, 已从 GitHub 读取安装列表"
            : "GitHub 未通过验证, 请检查 App 是否仍存在",
        );
      }
    } catch (error: unknown) {
      if (!silent) toast.error(errorText(error, "验证连接失败"));
    } finally {
      setBusy("");
    }
  }, []);

  useEffect(() => {
    if (!callbackHandledRef.current) {
      callbackHandledRef.current = true;
      const params: CallbackParams = readCallbackParams(searchParams);
      if (params.connected) toast.success(`GitHub App ${params.slug} 已创建并保存`);
      else if (params.error) toast.error(describeGithubError(params.error));
      if (params.connected || params.error) {
        setSearchParams(
          (current) => {
            const next = new URLSearchParams(current);
            for (const key of CALLBACK_KEYS) next.delete(key);
            return next;
          },
          { replace: true },
        );
      }
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const load = async (): Promise<void> => {
      try {
        const instances: MessagingInstance[] = await api.listInstances();
        const github: MessagingInstance | undefined = instances.find(
          (instance: MessagingInstance) => instance.kind === GITHUB_KIND,
        );
        if (github) {
          setInstanceId(github.id);
          setGithubInstance(github);
          await verify(github.id, true);
        }
      } catch (error: unknown) {
        toast.error(errorText(error, "加载 GitHub 实例失败"));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [verify]);

  const handleStart = async (): Promise<void> => {
    setBusy("start");
    try {
      const start: GithubManifestStart = await api.githubManifestStart();
      setInstanceId(start.instance_id);
      toast.info("正在跳转到 GitHub, 请在 GitHub 页面确认创建");
      submitManifest(start);
    } catch (error: unknown) {
      toast.error(errorText(error, "生成 GitHub App 清单失败"));
      setBusy("");
    }
  };

  const handleAttach = async (installation: GithubInstallation): Promise<void> => {
    if (instanceId === null) return;
    setBusy(`attach-${installation.id}`);
    try {
      const attached = await api.githubAttach(installation.id, instanceId);
      setAttachedId(attached.installation.id);
      toast.success(`已绑定 ${attached.installation.account || installation.id}`);
    } catch (error: unknown) {
      toast.error(errorText(error, "绑定安装失败"));
    } finally {
      setBusy("");
    }
  };

  const config = result?.app_config;
  const installations: GithubInstallation[] = result?.installations ?? [];

  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle className="flex items-center gap-2 text-sm">
          <IconGithub size={16} className="text-brand" />
          GitHub App 接入
        </CardTitle>
        {config && (
          <CardAction>
            <Badge variant="outline" dot={result?.verified ? "success" : "warning"}>
              {result?.verified ? "已接入" : "待验证"}
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3 px-4">
        {loading ? (
          <CardDescription className="text-xs">正在读取 GitHub 接入状态...</CardDescription>
        ) : !config ? (
          <>
            <CardDescription className="text-xs leading-relaxed">
              点下面的按钮会跳到 GitHub, 确认后自动创建 App 并把私钥与 webhook secret
              加密保存到本服务.
            </CardDescription>
            <Button disabled={busy === "start"} size="sm" onClick={() => void handleStart()}>
              {busy === "start" ? <Spin size="sm" /> : <IconGithub size={14} />}用 GitHub 一键创建
            </Button>
          </>
        ) : (
          <>
            <dl className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <dt className="text-muted-foreground">App</dt>
                <dd className="font-mono text-foreground">{config.app_slug}</dd>
              </div>
              <FlagRow label="私钥" ok={config.has_private_key} />
              <FlagRow label="Webhook secret" ok={config.has_webhook_secret} />
            </dl>

            <Button
              variant="outline"
              disabled={busy === "verify"}
              size="sm"
              onClick={() => instanceId !== null && void verify(instanceId, false)}
            >
              {busy === "verify" ? <Spin size="sm" /> : <IconRefresh size={14} />}
              验证连接
            </Button>

            <section aria-labelledby="github-installations">
              <h3
                id="github-installations"
                className="mb-1.5 text-xs font-medium text-muted-foreground"
              >
                安装列表
              </h3>
              {installations.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  还没有安装.
                  <Button variant="link" size="sm" className="h-auto px-1 text-xs" asChild>
                    <a
                      href={`https://github.com/apps/${config.app_slug}/installations/new`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      去 GitHub 安装这个 App
                    </a>
                  </Button>
                  , 装好后点「验证连接」.
                </p>
              ) : (
                <ItemGroup className="gap-2">
                  {installations.map((installation: GithubInstallation) => (
                    <Item key={installation.id} variant="muted" size="sm">
                      <ItemContent>
                        <ItemTitle className="truncate">
                          {installation.account || "未知账号"}
                        </ItemTitle>
                        <ItemDescription>#{installation.id}</ItemDescription>
                      </ItemContent>
                      <ItemActions reveal="always">
                        {attachedId === installation.id ? (
                          <Badge variant="outline" dot="success">
                            <IconCheck size={12} /> 已绑定
                          </Badge>
                        ) : (
                          <Button
                            disabled={busy === `attach-${installation.id}`}
                            size="sm"
                            variant="secondary"
                            onClick={() => void handleAttach(installation)}
                          >
                            {busy === `attach-${installation.id}` ? (
                              <Spin size="sm" />
                            ) : (
                              <IconLink size={14} />
                            )}
                            绑定到这个实例
                          </Button>
                        )}
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              )}
            </section>

            {githubInstance && <GithubOutboundSettings instance={githubInstance} />}
          </>
        )}
      </CardContent>
    </Card>
  );
}
