import { ThemeProvider } from "@hx/ui/theme";
import { Toaster } from "@hx/ui/ui/sonner";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { EmailAccount, UsableEmail } from "../types";
import { Accounts } from "./Accounts";

// 审计 #48 F-FE-01/05/06/07, F-PF-06 的回归用例

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverStub);

vi.mock("framer-motion", () => {
  const strip = ({
    animate: _a,
    exit: _e,
    initial: _i,
    layout: _l,
    values: _v,
    onReorder: _o,
    value: _val,
    dragListener: _dl,
    dragControls: _dc,
    axis: _ax,
    ...props
  }: Record<string, unknown>) => props;
  const tag =
    (name: string) =>
    ({ children, ...props }: { children?: React.ReactNode } & Record<string, unknown>) =>
      React.createElement(name, strip(props), children);
  const cache: Map<string, ReturnType<typeof tag>> = new Map();
  const motionTag = (name: string): ReturnType<typeof tag> => {
    const hit = cache.get(name) ?? tag(name);
    cache.set(name, hit);
    return hit;
  };
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    motion: new Proxy({}, { get: (_t, name: string) => motionTag(name) }),
    Reorder: { Group: tag("ul"), Item: tag("li") },
    useDragControls: () => ({ start: vi.fn() }),
  };
});

const getMessagesPage = vi.fn();
const verificationHistory = vi.fn();
const listBindings = vi.fn();
const fetchEmails = vi.fn();
const organizeUsableEmail = vi.fn();
const listEmailAccounts = vi.fn();
const streamRefresh = vi.fn();
const refreshAccounts = vi.fn();
const refreshEmails = vi.fn();

function makeEmail(id: number, label: string): UsableEmail {
  return {
    id,
    address: `${label.toLowerCase()}@example.com`,
    label,
    kind: "primary",
    status: "active",
    email_account_id: id + 100,
    platform_binding_count: 0,
  };
}

function makeAccount(email: UsableEmail, lastFetchAt?: string): EmailAccount {
  return {
    id: email.email_account_id ?? 0,
    provider: "custom",
    primary_address: email.address,
    display_name: email.label ?? "",
    status: "active",
    usable_emails: [email],
    last_fetch_at: lastFetchAt,
  };
}

let mockEmails: UsableEmail[] = [];
let mockAccounts: EmailAccount[] = [];

vi.mock("../api/client", () => ({
  api: {
    getMessagesPage: (...args: unknown[]) => getMessagesPage(...args),
    verificationHistory: (...args: unknown[]) => verificationHistory(...args),
    listBindings: (...args: unknown[]) => listBindings(...args),
    fetchEmails: (...args: unknown[]) => fetchEmails(...args),
    organizeUsableEmail: (...args: unknown[]) => organizeUsableEmail(...args),
    listEmailAccounts: (...args: unknown[]) => listEmailAccounts(...args),
    listPoolEntries: () => Promise.resolve([]),
  },
  streamRefresh: (...args: unknown[]) => streamRefresh(...args),
}));

vi.mock("../store/AppContext", () => ({
  useApp: () => ({
    accounts: mockAccounts,
    emails: mockEmails,
    groups: [],
    platforms: [],
    tags: [],
    deleteGroup: vi.fn(),
    deleteGroups: vi.fn(),
    reorderGroups: vi.fn(),
    refreshAccounts,
    refreshEmails,
    refreshGroupTokenStatus: vi.fn(),
  }),
}));

vi.mock("../hooks/useGroupTokenStatusPolling", () => ({
  useGroupTokenStatusPolling: () => undefined,
}));

function tree(): React.JSX.Element {
  return (
    <ThemeProvider>
      <Accounts />
      <Toaster />
    </ThemeProvider>
  );
}

function storedPage(subject: string) {
  return {
    messages: [
      {
        id: subject.length,
        from_address: "svc@example.com",
        recipient_address: "x@example.com",
        subject,
        body: "message body",
        received_at: "2026-12-29 10:00:00",
        created_at: "2026-12-29 10:00:00",
      },
    ],
    total: 1,
  };
}

const alpha: UsableEmail = makeEmail(7, "Alpha");
const beta: UsableEmail = makeEmail(8, "Beta");

beforeEach(() => {
  mockEmails = [alpha, beta];
  mockAccounts = [makeAccount(alpha), makeAccount(beta)];
  getMessagesPage.mockImplementation((id: number) =>
    Promise.resolve(storedPage(id === 7 ? "alpha mail" : "beta mail")),
  );
  verificationHistory.mockResolvedValue({ matches: [] });
  listBindings.mockResolvedValue([]);
  fetchEmails.mockResolvedValue({ messages_stored: 0, codes_found: 0, error: "" });
  organizeUsableEmail.mockResolvedValue({});
  refreshEmails.mockResolvedValue(undefined);
  listEmailAccounts.mockResolvedValue(mockAccounts);
});

afterEach(() => {
  vi.clearAllMocks();
});

test("F-FE-01: quick A→B switch shows B, never a stuck spinner or A's mail", async () => {
  let releaseAlpha: () => void = () => {};
  getMessagesPage.mockImplementation((id: number) =>
    id === 7
      ? new Promise((resolve) => {
          releaseAlpha = () => resolve(storedPage("alpha mail"));
        })
      : Promise.resolve(storedPage("beta mail")),
  );
  render(tree());

  fireEvent.click(screen.getByRole("button", { name: "Alpha" }));
  fireEvent.click(screen.getByRole("button", { name: "Beta" }));

  expect(await screen.findByText("beta mail")).toBeInTheDocument();
  releaseAlpha();
  await new Promise((r) => setTimeout(r, 450));
  expect(screen.queryByText("alpha mail")).not.toBeInTheDocument();
  expect(screen.queryByText("正在加载邮件数据…")).not.toBeInTheDocument();
  expect(screen.queryByText("正在同步最新邮件…")).not.toBeInTheDocument();
  // A 的自动拉取计时器随切换取消
  expect(fetchEmails).not.toHaveBeenCalledWith(7);
  await waitFor(() => expect(fetchEmails).toHaveBeenCalledWith(8));
});

test("F-PF-06: selecting a mailbox fetched moments ago does not hit IMAP", async () => {
  mockAccounts = [makeAccount(alpha, new Date().toISOString()), makeAccount(beta)];
  render(tree());

  fireEvent.click(screen.getByRole("button", { name: "Alpha" }));
  expect(await screen.findByText("alpha mail")).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 450));
  expect(fetchEmails).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "拉取" }));
  await waitFor(() => expect(fetchEmails).toHaveBeenCalledWith(7));
});

test("F-FE-07: detail header follows edits made to the selected mailbox", async () => {
  const view = render(tree());
  fireEvent.click(screen.getByRole("button", { name: "Alpha" }));
  expect(await screen.findByText("alpha mail")).toBeInTheDocument();

  const renamed: UsableEmail = { ...alpha, label: "Alpha Renamed" };
  mockEmails = [renamed, beta];
  view.rerender(tree());

  const detail = screen.getByRole("region", { name: "邮箱详情" });
  expect((await within(detail).findAllByText("Alpha Renamed")).length).toBeGreaterThan(0);
  expect(getMessagesPage).toHaveBeenCalledTimes(1);
});

test("F-FE-05: partial bulk-group failure still refreshes and keeps only failed rows selected", async () => {
  organizeUsableEmail.mockImplementation((id: number) =>
    id === 8 ? Promise.reject(new Error("boom")) : Promise.resolve({}),
  );
  render(tree());

  fireEvent.click(screen.getByRole("checkbox", { name: "选择 alpha@example.com 用于批量操作" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "选择 beta@example.com 用于批量操作" }));
  fireEvent.click(screen.getByRole("button", { name: "分组选中 (2)" }));
  fireEvent.click(await screen.findByRole("button", { name: "更新分组 (2)" }));

  expect(await screen.findByText(/1 个邮箱分组更新失败: boom/)).toBeInTheDocument();
  expect(refreshEmails).toHaveBeenCalledOnce();
  // 对话框留着, 只剩失败的那一个待重试
  expect(screen.getByRole("button", { name: "更新分组 (1)" })).toBeInTheDocument();
});

test("F-FE-06: refresh stream ending without complete re-enables the refresh buttons", async () => {
  streamRefresh.mockResolvedValue(undefined);
  render(tree());

  fireEvent.click(screen.getByRole("button", { name: "刷新全部" }));
  fireEvent.click(await screen.findByRole("button", { name: /确认刷新/ }));

  expect(await screen.findByText(/刷新连接已中断/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "刷新全部" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "刷新失败" })).toBeEnabled();
});
