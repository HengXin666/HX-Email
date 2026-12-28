import { Badge } from "@hx/ui/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@hx/ui/ui/item";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@hx/ui/ui/tabs";
import type React from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { IconCode, IconDatabase, IconGlobe, IconKey, IconShield } from "../components/icons";
import { Topbar } from "../components/layout";

type Method = "GET" | "POST" | "PUT" | "DELETE";
type Tab = "overview" | "endpoints" | "examples";

const TABS: { value: Tab; label: string }[] = [
  { value: "overview", label: "快速入门" },
  { value: "endpoints", label: "接口列表" },
  { value: "examples", label: "代码示例" },
];

const METHOD_CLASS: Record<Method, string> = {
  GET: "text-success",
  POST: "text-brand",
  PUT: "text-warning",
  DELETE: "text-destructive",
};

const ENDPOINT_GROUPS: { title: string; rows: [Method, string, string][] }[] = [
  {
    title: "系统 & 认证",
    rows: [
      ["GET", "/health", "健康检查"],
      ["POST", "/auth/login", "登录"],
      ["POST", "/auth/register", "注册"],
      ["POST", "/auth/logout", "注销"],
    ],
  },
  {
    title: "工作台",
    rows: [
      ["GET", "/workbench/overview", "工作台概览统计"],
      ["GET", "/workbench/usable-emails", "分页查询可用邮箱"],
      ["POST", "/groups", "创建分组"],
      ["POST", "/tags", "创建标签"],
    ],
  },
  {
    title: "可用邮箱",
    rows: [
      ["POST", "/usable-emails", "创建自定义邮箱"],
      ["GET", "/usable-emails", "所有可用邮箱"],
      ["PUT", "/usable-emails/:id/organize", "整理邮箱 (标签/分组)"],
      ["POST", "/usable-emails/:id/verification/read", "读取验证码"],
      ["GET", "/usable-emails/:id/verification/history", "验证历史"],
    ],
  },
  {
    title: "平台",
    rows: [
      ["POST", "/platforms", "创建平台"],
      ["GET", "/platforms", "平台列表"],
      ["PUT", "/platforms/:id", "更新平台"],
      ["POST", "/usable-emails/:id/platform-bindings", "绑定平台"],
    ],
  },
  {
    title: "邮箱池",
    rows: [
      ["POST", "/mail-pool/entries", "加入邮箱池"],
      ["GET", "/mail-pool/entries", "邮箱池列表"],
      ["POST", "/mail-pool/claim", "领取邮箱"],
      ["POST", "/mail-pool/entries/:id/release", "释放邮箱"],
    ],
  },
  {
    title: "接入源",
    rows: [
      ["POST", "/email-accounts", "添加接入源"],
      ["GET", "/email-accounts", "接入源列表"],
      ["POST", "/email-accounts/:id/aliases", "添加别名"],
    ],
  },
  {
    title: "临时邮箱",
    rows: [
      ["POST", "/temp-mail/cf/mailboxes", "创建临时邮箱"],
      ["GET", "/temp-mail/:id/messages", "查看消息"],
      ["GET", "/temp-mail/:id/codes", "提取验证码"],
      ["GET", "/temp-mail/:id/verification-links", "提取验证链接"],
    ],
  },
];

const FEATURES = [
  {
    icon: IconKey,
    tone: "text-brand",
    title: "Bearer Token",
    desc: "所有需要认证的接口通过 Header 传递 Authorization",
  },
  {
    icon: IconDatabase,
    tone: "text-success",
    title: "JSON 格式",
    desc: "请求/响应统一使用 JSON 格式，Content-Type: application/json",
  },
  {
    icon: IconShield,
    tone: "text-chart-1",
    title: "用户隔离",
    desc: "每个用户的数据相互隔离，Token 对应具体用户",
  },
];

const LOGIN_RESPONSE = `{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "username": "demo",
    "is_admin": false
  }
}`;

function examples(
  baseUrl: string,
  token: string,
): { title: string; language: string; code: string }[] {
  return [
    {
      title: "Python (requests)",
      language: "python",
      code: `import requests

BASE = "${baseUrl}"
TOKEN = "${token}"
HEADERS = {"Authorization": f"Bearer {TOKEN}"}

# 列出所有可用邮箱
r = requests.get(f"{BASE}/usable-emails", headers=HEADERS)
print(r.json())

# 读取某个邮箱的验证码
email_id = 1
r = requests.post(f"{BASE}/usable-emails/{email_id}/verification/read", headers=HEADERS)
for m in r.json()["matches"]:
    print(f"Code: {m['code']}, Link: {m['link']}")

# 为项目领取邮箱池中的邮箱
r = requests.post(f"{BASE}/mail-pool/claim",
    headers=HEADERS,
    json={"project_key": "my-project"})
print("Claimed:", r.json()["usable_email"]["address"])`,
    },
    {
      title: "TypeScript (fetch)",
      language: "typescript",
      code: `const BASE = "${baseUrl}"
const TOKEN = "${token}"

async function getCodes(emailId: number) {
  const res = await fetch(\`\${BASE}/usable-emails/\${emailId}/verification/read\`, {
    method: "POST",
    headers: { Authorization: \`Bearer \${TOKEN}\` }
  })
  const data = await res.json()
  return data.matches.map((m: any) => m.code).filter(Boolean)
}

const codes = await getCodes(1)
console.log("验证码:", codes)`,
    },
    {
      title: "cURL",
      language: "bash",
      code: `# 创建平台
curl -X POST ${baseUrl}/platforms \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"GitHub"}'

# 绑定邮箱到平台
curl -X POST ${baseUrl}/usable-emails/1/platform-bindings \\
  -H "Authorization: Bearer ${token}" \\
  -H "Content-Type: application/json" \\
  -d '{"platform_id":1,"status":"active","notes":"主账号"}'`,
    },
  ];
}

const CodeBlock: React.FC<{ title: string; language: string; code: string }> = ({
  title,
  language,
  code,
}) => (
  <CopyField
    label={title}
    aside={<span className="text-xs uppercase text-muted-foreground">{language}</span>}
    value={code}
    multiline
    maxHeight={480}
    variant="muted"
    wrap="anywhere"
    copyLabel={`复制${title}`}
    onCopy={() => toast.success("已复制")}
    onCopyError={() => toast.error("复制失败，请手动复制")}
  />
);

const isTab = (value: string | null): value is Tab => TABS.some((tab) => tab.value === value);

/** API 接入说明; 当前标签在 ?tab= */
export const ApiAccess: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab");
  const tab: Tab = isTab(rawTab) ? rawTab : "overview";
  const token = localStorage.getItem("hx_token") || "<your_token>";
  const baseUrl = `${window.location.origin}/api/v1`;

  const selectTab = (value: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === "overview") next.delete("tab");
        else next.set("tab", value);
        return next;
      },
      { replace: true },
    );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Topbar title="API 接入" subtitle="通过 REST API 集成 HX-Email 服务" />

      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
          <Card className="gap-4 py-6">
            <CardHeader className="flex items-start gap-4">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand text-brand-foreground">
                <IconCode size={22} />
              </div>
              <div className="min-w-0 space-y-1">
                <CardTitle className="text-xl">HX-Email REST API</CardTitle>
                <CardDescription className="max-w-2xl">
                  基于 FastAPI 构建，共 42
                  个端点，支持可用邮箱、平台绑定、临时邮箱、验证码读取等核心能力。
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Badge variant="outline" className="gap-2 py-1 font-normal">
                <IconGlobe size={12} className="text-brand" />
                <span className="text-muted-foreground">Base URL</span>
                <code className="break-all font-mono text-foreground">{baseUrl}</code>
              </Badge>
              <Badge variant="outline" className="gap-2 py-1 font-normal">
                <IconShield size={12} className="text-success" />
                <span className="text-muted-foreground">Bearer Token</span>
              </Badge>
            </CardContent>
          </Card>

          <Tabs value={tab} onValueChange={selectTab}>
            <TabsList variant="line">
              {TABS.map((item) => (
                <TabsTrigger key={item.value} value={item.value}>
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="overview" className="space-y-4 pt-3">
              <div className="grid gap-3 md:grid-cols-3">
                {FEATURES.map((item) => (
                  <Card key={item.title} className="gap-2 py-4">
                    <CardHeader className="px-4">
                      <item.icon size={20} className={item.tone} />
                      <CardTitle>{item.title}</CardTitle>
                      <CardDescription className="text-xs">{item.desc}</CardDescription>
                    </CardHeader>
                  </Card>
                ))}
              </div>
              <CodeBlock title="认证方式" language="http" code={`Authorization: Bearer ${token}`} />
              <CodeBlock
                title="登录获取 Token"
                language="bash"
                code={`curl -X POST ${baseUrl}/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"username":"demo","password":"demo"}'`}
              />
              <CodeBlock title="响应格式" language="json" code={LOGIN_RESPONSE} />
            </TabsContent>

            <TabsContent value="endpoints" className="pt-3">
              <Card className="gap-0 py-0">
                <CardHeader className="border-b px-4 py-2 [.border-b]:pb-2">
                  <CardDescription className="text-xs font-semibold uppercase tracking-wider">
                    42 个接口
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 p-2">
                  {ENDPOINT_GROUPS.map((group) => (
                    <section key={group.title} aria-label={group.title}>
                      <h3 className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-brand">
                        {group.title}
                      </h3>
                      <ItemGroup size="sm">
                        {group.rows.map(([method, path, desc]) => (
                          <Item key={`${method} ${path}`} size="sm">
                            <Badge
                              variant="outline"
                              className={`w-14 justify-center font-mono ${METHOD_CLASS[method]}`}
                            >
                              {method}
                            </Badge>
                            <ItemContent className="min-w-0 md:flex-row md:items-center md:gap-3">
                              <ItemTitle className="truncate font-mono text-xs md:flex-1">
                                {path}
                              </ItemTitle>
                              <ItemDescription className="md:flex-1">{desc}</ItemDescription>
                            </ItemContent>
                          </Item>
                        ))}
                      </ItemGroup>
                    </section>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="examples" className="space-y-5 pt-3">
              {examples(baseUrl, token).map((item) => (
                <CodeBlock key={item.title} {...item} />
              ))}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};
