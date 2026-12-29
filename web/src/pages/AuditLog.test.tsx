import { ThemeProvider } from "@hx/ui/theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../api/client";
import type { AuditLogEntry } from "../types";
import { AuditLog } from "./AuditLog";

vi.mock("../api/client", () => ({ api: { getAuditLogs: vi.fn() } }));

type ListResult = { logs: AuditLogEntry[]; total: number };

function logs(detail: string): ListResult {
  return {
    logs: [
      {
        id: 1,
        user_id: 1,
        action: "create",
        resource_type: "account",
        resource_id: 3,
        detail,
        ip_address: "127.0.0.1",
        created_at: "2026-12-29T08:00:00Z",
      },
    ],
    total: 1,
  };
}

const getLogs = vi.mocked(api.getAuditLogs);

beforeEach(() => {
  getLogs.mockReset();
});

test("an older slow response does not replace the newer filter result", async () => {
  let resolveOld: (value: ListResult) => void = () => undefined;
  getLogs
    .mockImplementationOnce(
      () =>
        new Promise<ListResult>((resolve) => {
          resolveOld = resolve;
        }),
    )
    .mockResolvedValue(logs("newer filter row"));
  render(
    <MemoryRouter initialEntries={["/audit"]}>
      <ThemeProvider>
        <AuditLog />
      </ThemeProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByRole("combobox")[0]);
  fireEvent.keyDown(await screen.findByRole("option", { name: "delete" }), { key: "Enter" });
  expect((await screen.findAllByText("newer filter row")).length).toBeGreaterThan(0);
  resolveOld(logs("older stale row"));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.queryAllByText("older stale row")).toHaveLength(0);
});

test("filters and paging come from the query string; a row opens its detail", async () => {
  getLogs.mockResolvedValue({ ...logs("row detail"), total: 120 });
  render(
    <MemoryRouter initialEntries={["/audit?action=delete&page=2"]}>
      <ThemeProvider>
        <AuditLog />
      </ThemeProvider>
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(getLogs).toHaveBeenCalledWith({ limit: 50, offset: 50, action: "delete" }),
  );
  fireEvent.click((await screen.findAllByText("row detail"))[0]);
  expect(await screen.findByText("审计记录 #1")).toBeInTheDocument();
});

test("audit rows are keyboard focusable and Enter opens the detail (F-FE-11)", async () => {
  getLogs.mockReset().mockResolvedValue(logs("keyboard row"));
  render(
    <MemoryRouter initialEntries={["/audit"]}>
      <ThemeProvider>
        <AuditLog />
      </ThemeProvider>
    </MemoryRouter>,
  );
  const row = (await screen.findAllByText("keyboard row"))[0]?.closest("tr") as HTMLElement;
  expect(row).toHaveAttribute("tabindex", "0");
  row.focus();
  fireEvent.keyDown(row, { key: "Enter" });
  expect(await screen.findByText("审计记录 #1")).toBeInTheDocument();
});
