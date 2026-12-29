import type React from "react";
import { IconCheck, IconCode, IconKey } from "../../../components/icons";
import { CodeSample, DocCard, GuideSteps } from "./docParts";

export const GoogleTokenGuide: React.FC = () => (
  <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
    <DocCard icon={<IconKey size={14} />} title="Google 一键授权流程">
      <GuideSteps
        steps={[
          {
            title: "无需填写邮箱",
            body: "新增 Gmail 时不用手动输入邮箱：生成授权链接后，在任意浏览器打开并登录对应的 Google 账号，系统会从 Google 自动读取邮箱。",
          },
          {
            title: "配置 Google Cloud OAuth 客户端",
            body: "按页面向导创建 Web application，保存 Client ID、Secret 和完全一致的回调地址。",
          },
          {
            title: "复制链接并授权",
            body: "授权链接不会被自动打开：复制后在需要授权的浏览器（或当前浏览器的其他标签页）中访问并同意邮件权限。",
          },
          {
            title: "自动持久化",
            body: "回调会校验账号身份，把 Refresh Token 加密写入自动创建（或更新）的 Gmail 账号，无需复制粘贴。",
          },
        ]}
      />
    </DocCard>
    <DocCard icon={<IconCheck size={14} />} title="持久化与安全">
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p>Google Client Secret 和 Refresh Token 均加密保存，页面不会回显。</p>
        <p>已有 Gmail 重新授权时，授权账号必须与本地地址一致，避免 Token 绑错账号。</p>
        <p>External + Testing 模式的邮件 Refresh Token 通常会在 7 天后失效。</p>
      </div>
    </DocCard>
  </div>
);

const CONFIG_SAMPLE = `PUT /api/v1/google-oauth/config
{
  "client_id": "<google client id>",
  "client_secret": "<google client secret>",
  "redirect_uri": "<origin>/api/v1/google-oauth/callback"
}`;

const EXISTING_SAMPLE = `POST /api/v1/email-accounts/1/google-oauth/prepare

// 返回 authorization_url；用户授权后 callback 会自动加密保存 refresh_token。`;

const CREATE_SAMPLE = `POST /api/v1/google-oauth/prepare
// 新增 Gmail：无需传邮箱，授权回调自动创建账号
// 可选 ?group_id=<id> 指定分组

GET /api/v1/google-oauth/flow/<state>/status
// 轮询授权完成状态：{"status":"pending|done|error|missing","email":"...","error":"..."}`;

export const GoogleTokenApiGuide: React.FC = () => (
  <div className="space-y-5">
    <DocCard icon={<IconCode size={14} />} title="Google OAuth API 顺序">
      <GuideSteps
        orientation="horizontal"
        steps={[
          { title: "保存客户端配置", body: "PUT /google-oauth/config" },
          {
            title: "生成授权链接",
            body: "POST /google-oauth/prepare（新增账号，无需邮箱）或 POST /email-accounts/{id}/google-oauth/prepare（已有账号）",
          },
          { title: "自动完成回调", body: "GET /google-oauth/callback 会校验邮箱并保存 Token" },
        ]}
      />
    </DocCard>
    <DocCard title="接口示例">
      <CodeSample label="保存客户端配置" code={CONFIG_SAMPLE} />
      <CodeSample label="已有账号授权" code={EXISTING_SAMPLE} />
      <CodeSample label="新增账号授权" code={CREATE_SAMPLE} />
    </DocCard>
  </div>
);
