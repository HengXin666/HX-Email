import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";
import { Settings } from "./Settings";

const mocks = vi.hoisted(() => ({
  user: { is_admin: true, username: "admin" } as { is_admin: boolean; username: string },
  listAdminUsers: vi.fn(),
}));

vi.mock("../api/client", () => ({
  api: {
    getSettings: vi.fn().mockResolvedValue({}),
    getVersionCheck: vi.fn().mockResolvedValue({ current_version: "1.0.0", has_update: false }),
    getDeploymentInfo: vi.fn().mockResolvedValue({ python_version: "3.12", platform: "Linux" }),
    getUpdateStatus: vi.fn().mockResolvedValue({ available: false, last_update: {} }),
    listGoogleVerificationFiles: vi.fn().mockResolvedValue({ files: [] }),
    patrolStatus: vi.fn().mockResolvedValue(null),
    getRegistrationSetting: vi.fn().mockResolvedValue({ registration_enabled: false }),
    listAdminUsers: mocks.listAdminUsers,
    getSyncStatus: vi.fn().mockResolvedValue(null),
  },
}));

// 每次调用返回新对象, 模拟上下文刷新引起的父级重渲染
vi.mock("../store/AppContext", () => ({
  useApp: () => ({ user: mocks.user, accounts: [], updateCredentials: vi.fn(), logout: vi.fn() }),
}));

const LocationProbe: React.FC = () => <div data-testid="location">{useLocation().search}</div>;

const tree = (path: string) => (
  <MemoryRouter initialEntries={[path]}>
    <Settings />
    <LocationProbe />
  </MemoryRouter>
);

const renderAt = (path: string) => render(tree(path));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = { is_admin: true, username: "admin" };
  mocks.listAdminUsers.mockResolvedValue([
    { id: 1, username: "admin", is_admin: true, email_account_count: 2, usable_email_count: 3 },
  ]);
});

test("user list is fetched once even when the page re-renders", async () => {
  const view = renderAt("/settings?tab=users");
  expect(await screen.findByText("admin")).toBeInTheDocument();

  view.rerender(tree("/settings?tab=users"));
  await waitFor(() => expect(mocks.listAdminUsers).toHaveBeenCalledTimes(1));
});

test("the active tab lives in ?tab= and survives a reload", async () => {
  renderAt("/settings?tab=sync");
  expect(await screen.findByRole("tab", { name: /主从同步/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByLabelText("主实例地址")).toBeInTheDocument();

  fireEvent.mouseDown(screen.getByRole("tab", { name: /API 安全/ }), { button: 0 });
  expect(screen.getByTestId("location")).toHaveTextContent("?tab=apisecurity");
  expect(await screen.findByText("外部 API Key")).toBeInTheDocument();

  fireEvent.mouseDown(screen.getByRole("tab", { name: /基础/ }), { button: 0 });
  expect(screen.getByTestId("location")).toBeEmptyDOMElement();
});

test("unknown or admin-only tabs fall back to basic for non-admins", async () => {
  mocks.user = { is_admin: false, username: "bob" };
  renderAt("/settings?tab=users");
  expect(await screen.findByRole("tab", { name: /基础/ })).toHaveAttribute("aria-selected", "true");
  expect(screen.queryByRole("tab", { name: /用户管理/ })).toBeNull();
  expect(mocks.listAdminUsers).not.toHaveBeenCalled();
});
