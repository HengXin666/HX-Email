import type React from "react";
import { IconCheck, IconDatabase, IconKey } from "../../../components/icons";
import { CodeSample, DocCard, GuideSteps } from "./docParts";
import { defaultRedirectUri } from "./tokenModel";

export const MicrosoftGuide: React.FC = () => (
  <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
    <DocCard icon={<IconKey size={14} />} title="使用流程">
      <GuideSteps
        steps={[
          {
            title: "配置 OAuth 参数",
            body: "填写 Client ID、Redirect URI、Scope。Tenant 固定为 consumers，适用于个人 Microsoft / Outlook 账号。",
          },
          {
            title: "生成授权链接",
            body: "点击“生成授权链接”后页面只展示链接，不再自动打开新窗口。复制链接后自行在浏览器中访问并授权。",
          },
          {
            title: "粘贴回调 URL 换取 Token",
            body: "授权完成后，把浏览器跳转到的完整 callback URL 粘贴回来，页面会通过后端 API 换取 refresh_token。",
          },
          {
            title: "保存到账号",
            body: "可以把 refresh_token 写入已有 Outlook 账号，也可以直接新建 Outlook 账号并保存凭证。",
          },
        ]}
      />
    </DocCard>
    <DocCard icon={<IconCheck size={14} />} title="当前约束">
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
        <p>页面不会自动跳转授权链接，避免弹窗拦截、误开窗口或丢失当前编辑状态。</p>
        <p>页签与服务商写在地址栏，并记住上次停留的页签，下次打开 token-tool 会恢复。</p>
        <p>offline_access 会强制保留，否则无法获取长期可刷新的 refresh_token。</p>
      </div>
    </DocCard>
  </div>
);

const prepareRequest = (): string => `POST /api/v1/token-tool/prepare
Content-Type: application/json
Authorization: Bearer <token>

{
  "client_id": "<azure app client id>",
  "redirect_uri": "${defaultRedirectUri()}",
  "scope": "offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Mail.Send",
  "tenant": "consumers",
  "prompt_consent": true
}`;

const PREPARE_RESPONSE = `{
  "success": true,
  "data": {
    "authorize_url": "https://login.microsoftonline.com/...",
    "authorization_url": "https://login.microsoftonline.com/...",
    "state": "...",
    "scope": "offline_access https://graph.microsoft.com/Mail.Read https://graph.microsoft.com/Mail.Send"
  }
}`;

const exchangeRequest = (): string => `POST /api/v1/token-tool/exchange
Content-Type: application/json
Authorization: Bearer <token>

{
  "callback_url": "${defaultRedirectUri()}?code=<code>&state=<state>"
}`;

const EXCHANGE_RESPONSE = `{
  "success": true,
  "data": {
    "client_id": "...",
    "refresh_token": "...",
    "access_token": "...",
    "expires_in": 3600,
    "token_type": "Bearer",
    "granted_scope": "...",
    "requested_scope": "..."
  }
}`;

const SAVE_REQUEST = `POST /api/v1/token-tool/save
Content-Type: application/json
Authorization: Bearer <token>

// 更新已有账号
{
  "mode": "update",
  "account_id": 1,
  "client_id": "...",
  "refresh_token": "..."
}

// 新建 Outlook 账号
{
  "mode": "create",
  "email": "user@outlook.com",
  "client_id": "...",
  "refresh_token": "..."
}`;

const SAVE_RESPONSE = `{
  "success": true,
  "data": {
    "account_id": 1,
    "email": "user@outlook.com"
  }
}`;

export const MicrosoftApiGuide: React.FC = () => (
  <div className="space-y-5">
    <DocCard icon={<IconDatabase size={14} />} title="API 调用顺序">
      <GuideSteps
        orientation="horizontal"
        steps={[
          {
            title: "获取凭证授权链接",
            body: "调用 prepare 接口，传入 OAuth 配置，返回 authorize_url 与 state。",
          },
          {
            title: "换取 refresh_token",
            body: "用户授权后，把 callback URL 传给 exchange 接口，后端解析 code/state 并换 token。",
          },
          {
            title: "添加或更新账号",
            body: "调用 save 接口，把 client_id 与 refresh_token 写入已有账号或创建新 Outlook 账号。",
          },
        ]}
      />
    </DocCard>
    <DocCard title="1. 获取授权链接">
      <CodeSample label="请求" code={prepareRequest()} />
      <CodeSample label="响应" code={PREPARE_RESPONSE} />
    </DocCard>
    <DocCard title="2. 通过回调 URL 换取 Token">
      <CodeSample label="请求" code={exchangeRequest()} />
      <CodeSample label="响应" code={EXCHANGE_RESPONSE} />
    </DocCard>
    <DocCard title="3. 添加账号或写入已有账号">
      <CodeSample label="请求" code={SAVE_REQUEST} />
      <CodeSample label="响应" code={SAVE_RESPONSE} />
    </DocCard>
  </div>
);
