import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ApiSecuritySettingsTab } from "./ApiSecuritySettingsTab";

const mocks = vi.hoisted(() => ({
  rotateExternalAPIKey: vi.fn(),
  getAPIKeyPlaintext: vi.fn(),
}));

vi.mock("../../../api/client", () => ({ api: mocks }));

const renderTab = (key: string) => {
  const setSetting = vi.fn();
  const toast = vi.fn();
  render(
    <ApiSecuritySettingsTab
      settings={{ external_api_key: key }}
      setSetting={setSetting}
      toast={toast}
      user={null}
      accounts={[]}
    />,
  );
  return { setSetting, toast };
};

test("生成 stays usable before any key exists (not inside a disabled field)", async () => {
  mocks.rotateExternalAPIKey.mockResolvedValue({ external_api_key: "hx_new_key" });
  const { setSetting, toast } = renderTab("");

  const generate = screen.getByRole("button", { name: "生成" });
  expect(generate.closest("[data-disabled]")).toBeNull();
  expect(screen.queryByRole("button", { name: "复制 API Key" })).toBeNull();
  fireEvent.click(generate);

  await waitFor(() => expect(setSetting).toHaveBeenCalledWith("external_api_key", "hx_new_key"));
  expect(toast).toHaveBeenCalledWith("外部 API Key 已生成", "success");
});

test("an existing key is shown in a copy field with 轮换", () => {
  renderTab("hx_abcdef123456");

  expect(screen.getByRole("button", { name: "复制 API Key" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "轮换" }).closest("[data-disabled]")).toBeNull();
});
