import { fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { expect, test, vi } from "vitest";
import { OptionSelect } from "./OptionSelect";

test("select uses the Radix combobox instead of a native select", async () => {
  const onChange = vi.fn();
  const { container } = render(
    <OptionSelect
      label="服务商"
      value="microsoft"
      onChange={onChange}
      options={[
        { value: "microsoft", label: "Microsoft Outlook" },
        { value: "google", label: "Google Gmail" },
      ]}
    />,
  );

  expect(container.querySelector("select")).toBeNull();
  fireEvent.click(screen.getByRole("combobox", { name: "服务商" }));
  fireEvent.keyDown(await screen.findByRole("option", { name: "Google Gmail" }), { key: "Enter" });
  expect(onChange).toHaveBeenCalledWith("google");
});

test("the trigger may shrink inside the Field grid so long labels cannot push it off screen", () => {
  render(
    <OptionSelect
      label="发件来源"
      value="1"
      onChange={() => undefined}
      options={[{ value: "1", label: "alice.alias@mail.example.test · 可用 · 账号凭据" }]}
    />,
  );
  // Field 是 grid, 子项默认 min-width:auto, 390 宽下长标签把触发器撑出卡片
  expect(screen.getByRole("combobox", { name: "发件来源" }).className).toMatch(
    /(^|\s)min-w-0(\s|$)/,
  );
});
