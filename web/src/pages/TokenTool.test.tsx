import { ThemeProvider } from "@hx/ui/theme";
import { Toaster } from "@hx/ui/ui/sonner";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";
import { TokenTool } from "./TokenTool";

// jsdom 没有 ResizeObserver, ToggleGroup 的滑块要用
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

const getGoogleOAuthConfig = vi.fn();
const getTokenToolConfig = vi.fn();
const listTokenToolAccounts = vi.fn();
const prepareGoogleOAuthNew = vi.fn();
const getGoogleOAuthFlowStatus = vi.fn();
const createEmailAccount = vi.fn();
const getAccountStats = vi.fn();
const listEmailAccounts = vi.fn();
const patrolStatus = vi.fn();
const patrolStart = vi.fn();
const patrolPause = vi.fn();
const patrolResume = vi.fn();
const patrolStop = vi.fn();
const subscribePatrol = vi.fn();
const prepareTokenTool = vi.fn();
const exchangeTokenTool = vi.fn();
const saveTokenTool = vi.fn();
const refreshAccounts = vi.fn();
const refreshEmails = vi.fn();

vi.mock("../api/client", () => ({
  api: {
    getGoogleOAuthConfig: (...args: unknown[]) => getGoogleOAuthConfig(...args),
    getTokenToolConfig: (...args: unknown[]) => getTokenToolConfig(...args),
    listTokenToolAccounts: (...args: unknown[]) => listTokenToolAccounts(...args),
    prepareGoogleOAuthNew: (...args: unknown[]) => prepareGoogleOAuthNew(...args),
    getGoogleOAuthFlowStatus: (...args: unknown[]) => getGoogleOAuthFlowStatus(...args),
    createEmailAccount: (...args: unknown[]) => createEmailAccount(...args),
    getAccountStats: (...args: unknown[]) => getAccountStats(...args),
    listEmailAccounts: (...args: unknown[]) => listEmailAccounts(...args),
    patrolStatus: (...args: unknown[]) => patrolStatus(...args),
    patrolStart: (...args: unknown[]) => patrolStart(...args),
    patrolPause: (...args: unknown[]) => patrolPause(...args),
    patrolResume: (...args: unknown[]) => patrolResume(...args),
    patrolStop: (...args: unknown[]) => patrolStop(...args),
    prepareTokenTool: (...args: unknown[]) => prepareTokenTool(...args),
    exchangeTokenTool: (...args: unknown[]) => exchangeTokenTool(...args),
    saveTokenTool: (...args: unknown[]) => saveTokenTool(...args),
  },
  subscribePatrol: (...args: unknown[]) => subscribePatrol(...args),
}));

vi.mock("../store/AppContext", () => ({
  useApp: () => ({ refreshAccounts, refreshEmails }),
}));

beforeEach(() => {
  window.localStorage.setItem("hx_token_tool_provider", "google");
  getTokenToolConfig.mockResolvedValue({
    client_id: "microsoft-client",
    redirect_uri: "http://localhost/token-tool/callback",
    scope: "offline_access",
    tenant: "consumers",
    prompt_consent: true,
  });
  listTokenToolAccounts.mockResolvedValue([
    { id: 7, email: "owner@gmail.com", status: "active", provider: "gmail" },
  ]);
  getGoogleOAuthConfig.mockResolvedValue({
    client_id: "google-client",
    redirect_uri: "http://localhost/api/v1/google-oauth/callback",
    has_client_secret: true,
  });
  prepareGoogleOAuthNew.mockResolvedValue({
    authorization_url: "https://accounts.google.com/o/oauth2/v2/auth?state=token-new",
    state: "token-new",
  });
  getGoogleOAuthFlowStatus.mockResolvedValue({
    status: "pending",
    email: "",
    error: "",
  });
  createEmailAccount.mockResolvedValue({
    id: 8,
    provider: "gmail",
    primary_address: "new-owner@gmail.com",
    display_name: "new-owner@gmail.com",
    status: "active",
    usable_emails: [],
  });
  getAccountStats.mockResolvedValue({
    total: 2,
    oauth: 2,
    microsoft: 1,
    google: 1,
    valid: 1,
    invalid: 1,
    unknown: 0,
    failed_refresh: 1,
    last_refresh: null,
    by_provider: [
      { provider: "outlook", count: 1 },
      { provider: "gmail", count: 1 },
    ],
    by_group: [],
    ungrouped: { total: 2, valid: 1, invalid: 1 },
    error_categories: [
      { provider: "outlook", category: "token_expired", label: "令牌失效/过期", count: 1 },
    ],
    age_buckets: [
      { label: "<7天", min: 0, max: 7, valid: 0, invalid: 0, unknown: 0 },
      { label: "7-14天", min: 7, max: 14, valid: 0, invalid: 0, unknown: 0 },
      { label: "14-30天", min: 14, max: 30, valid: 0, invalid: 0, unknown: 0 },
      { label: "30-60天", min: 30, max: 60, valid: 1, invalid: 0, unknown: 0 },
      { label: "60-90天", min: 60, max: 90, valid: 0, invalid: 0, unknown: 0 },
      { label: "90-180天", min: 90, max: 180, valid: 0, invalid: 0, unknown: 0 },
      { label: "180天+", min: 180, max: null, valid: 0, invalid: 1, unknown: 0 },
    ],
    daily_new: Array.from({ length: 30 }, (_, i) => ({
      date: `2026-07-${String(i + 1).padStart(2, "0")}`,
      count: i % 3,
    })),
    daily_refresh: Array.from({ length: 30 }, (_, i) => ({
      date: `2026-07-${String(i + 1).padStart(2, "0")}`,
      success: 2,
      failed: i % 2,
    })),
  });
  listEmailAccounts.mockResolvedValue([]);
  patrolStatus.mockResolvedValue({
    status: "idle",
    mode: "",
    mode_label: "",
    group_id: null,
    total: 0,
    current: 0,
    success: 0,
    failed: 0,
    email: "",
    started_at: null,
    finished_at: null,
    error: "",
  });
  subscribePatrol.mockResolvedValue(undefined);
});

test("token tool restores Google provider and shows the aligned guide", async () => {
  render(
    <MemoryRouter>
      <ThemeProvider>
        <TokenTool />
        <Toaster />
      </ThemeProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText("Google 一键授权流程")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "OAuth 服务商" })).toHaveTextContent("Google Gmail");
  expect(screen.getByText("自动持久化")).toBeInTheDocument();

  fireEvent.mouseDown(screen.getByRole("tab", { name: "页面 Token" }));
  expect(await screen.findByText("Google OAuth 一键授权")).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Gmail 账号" })).toHaveTextContent("owner@gmail.com");
  expect(getGoogleOAuthConfig).toHaveBeenCalled();
});

test("creating a Gmail account authorizes without typing an email and refreshes workspaces", async () => {
  window.localStorage.setItem("hx_token_tool_active_tab", "page-token");
  listTokenToolAccounts.mockResolvedValue([]);

  render(
    <MemoryRouter>
      <ThemeProvider>
        <TokenTool />
        <Toaster />
      </ThemeProvider>
    </MemoryRouter>,
  );

  const generateButton = await screen.findByRole("button", { name: "生成授权链接" });
  await waitFor(() => expect(generateButton).toBeEnabled());
  fireEvent.click(generateButton);

  await waitFor(() => {
    expect(prepareGoogleOAuthNew).toHaveBeenCalledWith(null);
  });
  expect(screen.queryByRole("textbox", { name: "Gmail 地址" })).not.toBeInTheDocument();

  getGoogleOAuthFlowStatus.mockResolvedValueOnce({
    status: "done",
    email: "new-owner@gmail.com",
    error: "",
  });
  fireEvent.click(screen.getByRole("button", { name: "我已完成授权" }));

  await waitFor(() => {
    expect(refreshAccounts).toHaveBeenCalledOnce();
  });
  expect(refreshEmails).toHaveBeenCalledOnce();
});

test("account-stats tab follows the selected provider from the dropdown", async () => {
  window.localStorage.setItem("hx_token_tool_provider", "microsoft");
  window.localStorage.setItem("hx_token_tool_active_tab", "guide");
  render(
    <MemoryRouter>
      <ThemeProvider>
        <TokenTool />
        <Toaster />
      </ThemeProvider>
    </MemoryRouter>,
  );

  fireEvent.mouseDown(screen.getByRole("tab", { name: "账号统计" }));
  expect(await screen.findByText("凭证概览")).toBeInTheDocument();
  // 统计请求带上当前服务商 (microsoft)
  await waitFor(() => expect(getAccountStats).toHaveBeenCalledWith("microsoft"));
  // 卡片标题标注当前服务商
  expect(screen.getAllByText(/Microsoft \(Outlook\)/).length).toBeGreaterThan(0);
  expect(screen.getByText("刷新失败原因分布（近 30 天，按错误码分类）")).toBeInTheDocument();
  expect(screen.getByText("令牌失效/过期")).toBeInTheDocument();
});

test("round-rate chart only plots patrol rounds and labels hover by cruise time", async () => {
  // 巡航轮 (scope='all', 每小时一次): 才是「每次刷新成功率」的粒度。
  // single 手动单刷由服务端排除, 前端不应出现。
  const patrolRounds = Array.from({ length: 12 }, (_, i) => ({
    round_id: 1000 + i,
    started_at: `2026-08-29T${String(8 + i).padStart(2, "0")}:47:46.000000+00:00`,
    scope: "all",
    total: 305,
    success: i % 3 === 0 ? 120 : 153,
    failed: i % 3 === 0 ? 185 : 152,
    success_rate: i % 3 === 0 ? 39.3 : 50.2,
  }));
  getAccountStats.mockResolvedValue({
    total: 2,
    oauth: 2,
    microsoft: 1,
    google: 1,
    valid: 2,
    invalid: 0,
    unknown: 0,
    failed_refresh: 0,
    last_refresh: null,
    by_provider: [
      { provider: "outlook", count: 1 },
      { provider: "gmail", count: 1 },
    ],
    by_group: [],
    ungrouped: { total: 2, valid: 2, invalid: 0 },
    error_categories: [],
    age_buckets: [],
    daily_new: [],
    daily_refresh: [],
    refresh_rounds: patrolRounds,
  });
  window.localStorage.setItem("hx_token_tool_provider", "microsoft");
  window.localStorage.setItem("hx_token_tool_active_tab", "guide");

  render(
    <MemoryRouter>
      <ThemeProvider>
        <TokenTool />
        <Toaster />
      </ThemeProvider>
    </MemoryRouter>,
  );

  fireEvent.mouseDown(screen.getByRole("tab", { name: "账号统计" }));
  expect(await screen.findByText("每次巡航成功率（近 30 次巡航）")).toBeInTheDocument();

  // 横轴刻度: 12 轮 > 8 → 取 前/中/末 三个时间标签, 必须互不相同 (每次巡航时间点)
  const chartCard = screen
    .getByText("每次巡航成功率（近 30 次巡航）")
    .closest('[data-slot="card"]') as HTMLElement;
  // 刻度容器在绘图区下方: 取全部 3 个时间标签
  const axisRow = chartCard.querySelector(".mt-1.flex");
  expect(axisRow).not.toBeNull();
  const axisLabels = Array.from((axisRow as HTMLElement).querySelectorAll("span")).map(
    (el) => el.textContent ?? "",
  );
  expect(axisLabels).toHaveLength(3);
  expect(new Set(axisLabels).size).toBe(3); // 前/中/末各不同

  // 悬浮提示: 模拟鼠标移动到最后一个巡航点, 横坐标=该次巡航时间 + 全量巡航明细
  const plotArea = chartCard.querySelector(".relative.flex-1");
  expect(plotArea).not.toBeNull();
  const originalRect = Element.prototype.getBoundingClientRect;
  Element.prototype.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 300, height: 168, right: 300, bottom: 168 }) as DOMRect;
  try {
    fireEvent.mouseMove(plotArea as HTMLElement, { clientX: 9999, clientY: 50 });
    expect(
      within(plotArea as HTMLElement).getByText("全量巡航 · 成功 153 / 总数 305（失败 152）"),
    ).toBeInTheDocument();
  } finally {
    Element.prototype.getBoundingClientRect = originalRect;
  }
});

test("microsoft page-token flow comes from the query string and keeps offline_access", async () => {
  listTokenToolAccounts.mockResolvedValue([
    { id: 3, email: "me@outlook.com", status: "active", provider: "outlook" },
  ]);
  prepareTokenTool.mockResolvedValue({
    authorize_url: "https://login.microsoftonline.com/authorize?x=1",
    state: "st-1",
  });
  exchangeTokenTool.mockResolvedValue({ client_id: "cid", refresh_token: "rt-123" });
  saveTokenTool.mockResolvedValue({ account_id: 3, email: "me@outlook.com" });

  render(
    <MemoryRouter initialEntries={["/token-tool?provider=microsoft&tab=page-token"]}>
      <ThemeProvider>
        <TokenTool />
        <Toaster />
      </ThemeProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText("OAuth 配置")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "添加 scope" }), {
    target: { value: "User.Read" },
  });
  fireEvent.click(screen.getByRole("button", { name: "添加" }));
  expect(screen.getByRole("button", { name: "移除 User.Read" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "移除 offline_access" })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "生成授权链接" }));
  expect(
    await screen.findByDisplayValue("https://login.microsoftonline.com/authorize?x=1"),
  ).toBeInTheDocument();
  expect(prepareTokenTool.mock.calls[0]?.[0].scope).toContain("offline_access");

  fireEvent.change(screen.getByRole("textbox", { name: "回调 URL" }), {
    target: { value: "http://localhost/token-tool/callback?code=c&state=st-1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "换取 refresh_token" }));
  expect(await screen.findByDisplayValue("rt-123")).toBeInTheDocument();
  expect(exchangeTokenTool).toHaveBeenCalledWith({
    callback_url: "http://localhost/token-tool/callback?code=c&state=st-1",
  });
});
