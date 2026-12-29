import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { AutomationSettingsTab } from "./automation/AutomationSettingsTab";
import { ApiSecuritySettingsTab } from "./tabs/ApiSecuritySettingsTab";
import { BasicSettingsTab } from "./tabs/BasicSettingsTab";
import { TempMailSettingsTab } from "./tabs/TempMailSettingsTab";
import { UserManagementSettingsTab } from "./tabs/UserManagementSettingsTab";
import type { SettingsTabProps } from "./types";

vi.mock("../../api/client", () => ({
  api: new Proxy({}, { get: () => () => new Promise(() => undefined) }),
}));

vi.mock("../../store/AppContext", () => ({
  useApp: () => ({ updateCredentials: vi.fn(), logout: vi.fn() }),
}));

const props = (settings: Record<string, string> = {}): SettingsTabProps => ({
  settings,
  setSetting: vi.fn(),
  toast: vi.fn(),
  user: { is_admin: true, username: "admin" },
  accounts: [],
});

// F-FE-11: 每个开关都要有可读名称
test("basic tab switches are named", () => {
  render(<BasicSettingsTab {...props()} />);
  expect(screen.getByRole("switch", { name: /启用验证码 AI/ })).toBeInTheDocument();
  expect(screen.getByRole("switch", { name: /后台定时随机刷新/ })).toBeInTheDocument();
});

test("api security switches are named", () => {
  render(<ApiSecuritySettingsTab {...props()} />);
  expect(screen.getByRole("switch", { name: /隐藏原始邮件内容/ })).toBeInTheDocument();
  expect(screen.getByRole("switch", { name: /禁用等待邮件接口/ })).toBeInTheDocument();
  expect(screen.getByRole("switch", { name: /启用外部邮箱池/ })).toBeInTheDocument();
});

test("automation switches are named", () => {
  render(<AutomationSettingsTab {...props()} />);
  for (const label of [
    /定期检查新邮件/,
    /自动轮询组内邮箱/,
    /发送新邮件通知与转发/,
    /新邮件系统通知/,
    /收到新邮件后转发/,
    /启用 Telegram/,
    /启用 Webhook/,
  ]) {
    expect(screen.getByRole("switch", { name: label })).toBeInTheDocument();
  }
});

test("temp mail upstream switch is named after the upstream", () => {
  render(
    <TempMailSettingsTab
      {...props({
        cf_worker_upstreams: JSON.stringify([
          { id: "u1", name: "主 Worker", base_url: "", admin_key: "", enabled: true },
        ]),
      })}
    />,
  );
  expect(screen.getByRole("switch", { name: /启用上游 主 Worker/ })).toBeInTheDocument();
});

test("registration switch is named", () => {
  render(<UserManagementSettingsTab {...props()} />);
  expect(screen.getByRole("switch", { name: /允许新用户注册/ })).toBeInTheDocument();
});
