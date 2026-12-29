import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useVisiblePolling } from "./useVisiblePolling";

let visibility: DocumentVisibilityState = "visible";

beforeEach(() => {
  vi.useFakeTimers();
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setVisibility(next: DocumentVisibilityState): void {
  visibility = next;
  document.dispatchEvent(new Event("visibilitychange"));
}

test("stops while hidden and ticks at once when visible again", () => {
  const tick = vi.fn();
  renderHook(() => useVisiblePolling(tick, { intervalMs: 1000 }));
  vi.advanceTimersByTime(2000);
  expect(tick).toHaveBeenCalledTimes(2);
  setVisibility("hidden");
  vi.advanceTimersByTime(10_000);
  expect(tick).toHaveBeenCalledTimes(2);
  setVisibility("visible");
  expect(tick).toHaveBeenCalledTimes(3);
});

test("slows down while hidden when a hidden interval is given", () => {
  const tick = vi.fn();
  renderHook(() =>
    useVisiblePolling(tick, { intervalMs: 1000, hiddenIntervalMs: 5000, immediate: true }),
  );
  expect(tick).toHaveBeenCalledTimes(1);
  setVisibility("hidden");
  vi.advanceTimersByTime(4999);
  expect(tick).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  expect(tick).toHaveBeenCalledTimes(2);
});
