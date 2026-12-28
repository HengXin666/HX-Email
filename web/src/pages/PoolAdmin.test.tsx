import { ThemeProvider } from "@hx/ui/theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../api/client";
import type { Pagination, PoolAdminAccount } from "../types";
import { PoolAdmin } from "./PoolAdmin";

vi.mock("../api/client", () => ({
  api: { listPoolAdminAccounts: vi.fn(), executePoolAction: vi.fn() },
}));

type ListResult = { accounts: PoolAdminAccount[]; pagination: Pagination };

function page(email: string): ListResult {
  return {
    accounts: [
      {
        id: 1,
        usable_email_id: 1,
        entry_id: 1,
        email,
        provider: "outlook",
        pool_status: "available",
        group_name: "",
        claimed_by: "",
        claimed_at: "",
        status: "active",
      },
    ],
    pagination: { page: 1, page_size: 20, total_count: 1, total_pages: 1 },
  };
}

function renderPage(): void {
  render(
    <MemoryRouter initialEntries={["/pool-admin"]}>
      <ThemeProvider>
        <PoolAdmin />
      </ThemeProvider>
    </MemoryRouter>,
  );
}

const list = vi.mocked(api.listPoolAdminAccounts);

beforeEach(() => {
  list.mockReset();
});

test("search waits for typing to pause before requesting", async () => {
  list.mockResolvedValue(page("a@example.com"));
  renderPage();
  await screen.findByText("a@example.com");
  const input = screen.getByPlaceholderText("搜索邮箱...");
  fireEvent.change(input, { target: { value: "a" } });
  fireEvent.change(input, { target: { value: "ab" } });
  fireEvent.change(input, { target: { value: "abc" } });
  await waitFor(() => expect(list.mock.calls.at(-1)?.[0].search).toBe("abc"));
  const searched = list.mock.calls.filter(([params]) => params.search !== undefined);
  expect(searched).toHaveLength(1);
});

test("an older slow response does not replace a newer one", async () => {
  let resolveOld: (value: ListResult) => void = () => undefined;
  list
    .mockImplementationOnce(
      () =>
        new Promise<ListResult>((resolve) => {
          resolveOld = resolve;
        }),
    )
    .mockResolvedValue(page("new@example.com"));
  renderPage();
  fireEvent.change(screen.getByPlaceholderText("搜索邮箱..."), { target: { value: "new" } });
  await screen.findByText("new@example.com");
  resolveOld(page("old@example.com"));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryByText("old@example.com")).not.toBeInTheDocument();
  expect(screen.getByText("new@example.com")).toBeInTheDocument();
});

test("danger actions ask for confirmation; filters come from the query string", async () => {
  list.mockResolvedValue(page("a@example.com"));
  vi.mocked(api.executePoolAction).mockResolvedValue({ success: true, message: "ok" });
  render(
    <MemoryRouter initialEntries={["/pool-admin?status=available&q=a&page=2"]}>
      <ThemeProvider>
        <PoolAdmin />
      </ThemeProvider>
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(list).toHaveBeenCalledWith({
      page: 2,
      page_size: 20,
      pool_status: "available",
      search: "a",
    }),
  );
  fireEvent.click(await screen.findByRole("button", { name: "冻结" }));
  expect(api.executePoolAction).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "确认" }));
  await waitFor(() => expect(api.executePoolAction).toHaveBeenCalledWith(1, "freeze"));
});
