import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, test, vi } from "vitest";
import type { UsableEmail } from "../../types";
import { OverviewWorkbench } from "./OverviewWorkbench";

const email = (id: number, address: string): UsableEmail =>
  ({ id, address, kind: "primary", status: "active", label: "" }) as UsableEmail;

const LocationProbe = () => <output data-testid="loc">{useLocation().search}</output>;

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <OverviewWorkbench
        overview={null}
        emails={[email(1, "a@example.com"), email(2, "b@example.com")]}
        groups={[]}
        platforms={[]}
        accounts={[]}
        verificationStats={null}
        poolStats={null}
        activityStats={null}
        latestMessages={[]}
        statsLoading={false}
        onRefreshStats={vi.fn(async () => undefined)}
        onNavigate={vi.fn()}
      />
      <LocationProbe />
    </MemoryRouter>,
  );

test("mail view and selected mailbox live in the query string", () => {
  renderAt("/overview?view=emails&email=2");
  expect(screen.getByRole("tab", { name: "邮箱" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("heading", { name: "b@example.com" })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /a@example\.com/ }));
  expect(screen.getByTestId("loc")).toHaveTextContent("email=1");
  expect(screen.getByRole("heading", { name: "a@example.com" })).toBeInTheDocument();
});

test("defaults to latest mail and the first mailbox", () => {
  renderAt("/overview");
  expect(screen.getByRole("tab", { name: "最新邮件" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("尚未收取邮件")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "a@example.com" })).toBeInTheDocument();
});
