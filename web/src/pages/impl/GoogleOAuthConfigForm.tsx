import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../api/client";
import { IconCheck, IconSettings } from "../../components/icons";
import type { GoogleOAuthConfig } from "../../types";
import { GoogleOAuthGuide } from "./GoogleOAuthGuide";

const defaultRedirectUri = (): string => `${window.location.origin}/api/v1/google-oauth/callback`;

interface GoogleOAuthConfigFormProps {
  onConfigReady?: (ready: boolean) => void;
}

/**
 * Google Cloud OAuth client configuration (Client ID / Secret / Redirect URI).
 * The saved config lives server-side in system_settings; the authorize link
 * is generated against it.
 */
export function GoogleOAuthConfigForm({ onConfigReady }: GoogleOAuthConfigFormProps) {
  const [config, setConfig] = useState<GoogleOAuthConfig>({
    client_id: "",
    redirect_uri: defaultRedirectUri(),
    has_client_secret: false,
  });
  const [clientSecret, setClientSecret] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [hasSavedConfig, setHasSavedConfig] = useState(false);
  const [action, setAction] = useState<"save" | null>(null);

  useEffect(() => {
    let isCancelled = false;
    api
      .getGoogleOAuthConfig()
      .then((remote: GoogleOAuthConfig) => {
        if (isCancelled) return;
        setConfig({
          ...remote,
          redirect_uri: remote.redirect_uri || defaultRedirectUri(),
        });
        const ready = Boolean(remote.client_id && remote.redirect_uri);
        setHasSavedConfig(ready);
        onConfigReady?.(ready);
      })
      .catch((error: unknown) => {
        if (!isCancelled)
          toast.error(error instanceof Error ? error.message : "加载 OAuth 配置失败");
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false);
      });
    return () => {
      isCancelled = true;
    };
  }, []);

  const notifyReady = (ready: boolean): void => {
    setHasSavedConfig(ready);
    onConfigReady?.(ready);
  };

  const handleSave = async (): Promise<void> => {
    setAction("save");
    try {
      const saved = await api.saveGoogleOAuthConfig({
        client_id: config.client_id.trim(),
        client_secret: clientSecret.trim(),
        redirect_uri: config.redirect_uri.trim(),
      });
      setConfig(saved);
      setClientSecret("");
      notifyReady(Boolean(saved.client_id && saved.redirect_uri));
      toast.success("Google OAuth 配置已保存");
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : "保存 OAuth 配置失败");
    } finally {
      setAction(null);
    }
  };

  if (isLoading) return null;

  return (
    <div className="space-y-2">
      <GoogleOAuthGuide redirectUri={config.redirect_uri} hasSavedConfig={hasSavedConfig} />
      <Field label="Google OAuth Client ID">
        <Input
          value={config.client_id}
          onChange={(event) => {
            notifyReady(false);
            setConfig((current) => ({ ...current, client_id: event.target.value }));
          }}
          placeholder="xxxxxxxx.apps.googleusercontent.com"
        />
      </Field>
      <Field
        label={config.has_client_secret ? "Client Secret（已保存，留空保持不变）" : "Client Secret"}
      >
        <Input
          type="password"
          value={clientSecret}
          onChange={(event) => {
            notifyReady(false);
            setClientSecret(event.target.value);
          }}
          placeholder={config.has_client_secret ? "已安全保存" : "Google OAuth Client Secret"}
        />
      </Field>
      <Field label="授权回调地址">
        <Input
          value={config.redirect_uri}
          onChange={(event) => {
            notifyReady(false);
            setConfig((current) => ({ ...current, redirect_uri: event.target.value }));
          }}
        />
      </Field>
      <div className="flex items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1 text-[11px] text-gh-text-secondary">
          {hasSavedConfig ? (
            <IconCheck size={11} className="text-gh-success" />
          ) : (
            <IconSettings size={11} />
          )}
          {hasSavedConfig ? "OAuth 客户端已配置" : "请先保存 OAuth 客户端配置"}
        </span>
        <Button disabled={action === "save"} variant="ghost" size="sm" onClick={handleSave}>
          {action === "save" && <Spin size="sm" />}
          保存配置
        </Button>
      </div>
    </div>
  );
}
