import { act, render, screen } from "@testing-library/react";
import type React from "react";
import { useEffect } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { MessagingInstance } from "../../types";
import { QqLoginDialog } from "./QqLoginDialog";
import { useQqLogin } from "./useQqLogin";
import "./jsdom_shims";

const qrBlob = vi.fn(() => Promise.resolve(new Blob(["png"])));

vi.mock("../../api/client", () => ({
  api: {
    probeLogin: () =>
      Promise.resolve({
        webui_reachable: false,
        api_reachable: true,
        webui_url: "",
        api_base_url: "http://127.0.0.1:3000",
        message: "",
      }),
    qrBlob: () => qrBlob(),
  },
}));

const instance: MessagingInstance = {
  id: 3,
  kind: "qq",
  name: "QQ 机器人",
  status: "stopped",
  config: { embedded_engine: "true" },
  created_at: "",
  updated_at: "",
};

const Harness: React.FC = () => {
  const login = useQqLogin(
    () => Promise.resolve(),
    () => undefined,
  );
  const { open } = login;
  useEffect(() => open(instance), [open]);
  return <QqLoginDialog state={login} />;
};

let visibility: DocumentVisibilityState = "visible";

const setVisibility = (next: DocumentVisibilityState): void => {
  visibility = next;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
  URL.createObjectURL = () => "blob:qr";
  URL.revokeObjectURL = () => undefined;
  qrBlob.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

test("QR polling pauses while the tab is hidden and resumes on return (F-PF-07)", async () => {
  render(<Harness />);
  expect(await screen.findByAltText("QQ 登录二维码")).toBeInTheDocument();
  const initial = qrBlob.mock.calls.length;

  await act(() => vi.advanceTimersByTimeAsync(6000));
  expect(qrBlob.mock.calls.length).toBe(initial + 2);

  act(() => setVisibility("hidden"));
  const hidden = qrBlob.mock.calls.length;
  await act(() => vi.advanceTimersByTimeAsync(30000));
  expect(qrBlob.mock.calls.length).toBe(hidden);

  act(() => setVisibility("visible"));
  expect(qrBlob.mock.calls.length).toBe(hidden + 1);
  await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(qrBlob.mock.calls.length).toBe(hidden + 2);
});
