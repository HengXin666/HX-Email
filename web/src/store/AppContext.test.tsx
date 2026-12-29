import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { AppProvider, useApp } from "./AppContext";

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  listEmailAccounts: vi.fn(),
  listUsableEmails: vi.fn(),
  createTempMail: vi.fn(),
}));

vi.mock("../api/client", () => ({
  api: {
    getMe: mocks.getMe,
    listGroups: vi.fn(async () => []),
    listUsableEmails: mocks.listUsableEmails,
    listPlatforms: vi.fn(async () => []),
    listEmailAccounts: mocks.listEmailAccounts,
    getGroupTokenStatus: vi.fn(async () => ({})),
    listTags: vi.fn(async () => []),
    overview: vi.fn(async () => null),
    createTempMail: mocks.createTempMail,
  },
}));

afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

const Probe: React.FC = () => {
  const { user, emails, createTempMail } = useApp();
  return (
    <div>
      <span>{user ? `${user.username}:${user.is_admin ? "admin" : "member"}` : "no-user"}</span>
      <span>emails:{emails.map((e) => e.address).join(",")}</span>
      <button type="button" onClick={() => void createTempMail("t")}>
        temp
      </button>
    </div>
  );
};

test("a token without a stored user asks /auth/me instead of assuming admin", async () => {
  window.localStorage.setItem("hx_token", "tok");
  mocks.getMe.mockResolvedValue({ id: 7, username: "alice", is_admin: false });
  mocks.listUsableEmails.mockResolvedValue([]);
  mocks.listEmailAccounts.mockResolvedValue([]);
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
  expect(screen.getByText("no-user")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText("alice:member")).toBeInTheDocument());
  expect(JSON.parse(window.localStorage.getItem("hx_user") ?? "{}").id).toBe(7);
});

test("boot loads each list once and a new temp mail is merged without refetching", async () => {
  window.localStorage.setItem("hx_token", "tok");
  window.localStorage.setItem("hx_user", JSON.stringify({ id: 1, username: "a", is_admin: true }));
  mocks.listUsableEmails.mockResolvedValue([
    { id: 1, address: "a@x.com", label: "", kind: "primary", status: "active" },
  ]);
  mocks.listEmailAccounts.mockResolvedValue([]);
  mocks.createTempMail.mockResolvedValue({
    id: 2,
    address: "t@tmp.com",
    label: "t",
    kind: "temp",
    status: "active",
  });
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
  await waitFor(() => expect(screen.getByText("emails:a@x.com")).toBeInTheDocument());
  screen.getByRole("button", { name: "temp" }).click();
  await waitFor(() => expect(screen.getByText("emails:a@x.com,t@tmp.com")).toBeInTheDocument());
  expect(mocks.listUsableEmails).toHaveBeenCalledTimes(1);
  expect(mocks.listEmailAccounts).toHaveBeenCalledTimes(1);
  expect(mocks.getMe).not.toHaveBeenCalled();
});
