import { act, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Overview } from "./Overview";

const refreshOverview = vi.fn(async () => undefined);
const getLatestMessages = vi.fn(async () => []);
let overview: object | null = null;

vi.mock("../store/AppContext", () => ({
  useApp: () => ({
    overview,
    emails: [],
    groups: [],
    platforms: [],
    accounts: [],
    refreshOverview,
  }),
}));

vi.mock("../api/client", () => ({
  api: {
    getVerificationStats: async () => null,
    getPoolStats: async () => null,
    getActivityStats: async () => null,
    getLatestMessages: (...args: unknown[]) => getLatestMessages(...(args as [])),
  },
}));

vi.mock("../components/layout", () => ({ Topbar: () => null }));
vi.mock("./impl/OverviewWorkbench", () => ({ OverviewWorkbench: () => null }));

let visibility: DocumentVisibilityState = "visible";
const setVisibility = (state: DocumentVisibilityState): void => {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  refreshOverview.mockClear();
  getLatestMessages.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const renderOverview = () =>
  render(
    <MemoryRouter>
      <Overview />
    </MemoryRouter>,
  );

test("cold load fetches the overview once (the app context no longer does)", () => {
  overview = null;
  renderOverview();
  expect(refreshOverview).toHaveBeenCalledTimes(1);
});

test("returning to the page with data refreshes the overview once", () => {
  overview = { usable_email_count: 1 };
  renderOverview();
  expect(refreshOverview).toHaveBeenCalledTimes(1);
});

test("latest mail polling stops while the tab is hidden and catches up when shown", async () => {
  overview = null;
  renderOverview();
  const initial = getLatestMessages.mock.calls.length;

  await act(async () => vi.advanceTimersByTime(30_000));
  expect(getLatestMessages.mock.calls.length).toBe(initial + 1);

  act(() => setVisibility("hidden"));
  await act(async () => vi.advanceTimersByTime(120_000));
  expect(getLatestMessages.mock.calls.length).toBe(initial + 1);

  act(() => setVisibility("visible"));
  expect(getLatestMessages.mock.calls.length).toBe(initial + 2);
  await act(async () => vi.advanceTimersByTime(30_000));
  expect(getLatestMessages.mock.calls.length).toBe(initial + 3);
});
