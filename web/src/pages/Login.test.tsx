import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Login } from "./Login";

const login = vi.fn(async () => undefined);

vi.mock("../store/AppContext", () => ({
  useApp: () => ({ login, register: vi.fn() }),
}));

// jsdom 没有 ResizeObserver; @hx/ui Checkbox 要用
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  },
);

beforeEach(() => login.mockClear());
afterEach(() => window.localStorage.clear());

const storedValues = (): string[] =>
  Array.from({ length: window.localStorage.length }, (_, i) => {
    const key = window.localStorage.key(i) ?? "";
    return window.localStorage.getItem(key) ?? "";
  });

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={["/login"]}>
      <Login />
    </MemoryRouter>,
  );

test("remembering the login never writes the password to browser storage", async () => {
  renderLogin();
  fireEvent.change(screen.getByLabelText("用户名"), { target: { value: "alice" } });
  fireEvent.change(screen.getByLabelText("密码"), { target: { value: "p4ss-secret" } });
  const remember = screen.getByRole("checkbox", { name: /^记住/ });
  if (remember.getAttribute("aria-checked") !== "true") fireEvent.click(remember);
  fireEvent.click(screen.getByRole("button", { name: "登录" }));

  await waitFor(() => expect(login).toHaveBeenCalledWith("alice", "p4ss-secret"));
  expect(storedValues().some((value) => value.includes("p4ss-secret"))).toBe(false);
  expect(window.localStorage.getItem("hx_last_username")).toBe("alice");
});

test("a password stored by an older version is purged and never used", async () => {
  window.localStorage.setItem("hx_last_username", "alice");
  window.localStorage.setItem("hx_password", "old-secret");
  window.localStorage.setItem("hx_remember_password", "true");
  window.localStorage.setItem("hx_auto_login", "true");

  renderLogin();

  expect(screen.getByLabelText("用户名")).toHaveValue("alice");
  expect(screen.getByLabelText("密码")).toHaveValue("");
  expect(window.localStorage.getItem("hx_password")).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(login).not.toHaveBeenCalled();
});

test("unticking remember username forgets it after login", async () => {
  window.localStorage.setItem("hx_last_username", "alice");
  renderLogin();
  fireEvent.change(screen.getByLabelText("密码"), { target: { value: "pw" } });
  const remember = screen.getByRole("checkbox", { name: /^记住/ });
  if (remember.getAttribute("aria-checked") === "true") fireEvent.click(remember);
  fireEvent.click(screen.getByRole("button", { name: "登录" }));

  await waitFor(() => expect(login).toHaveBeenCalled());
  expect(window.localStorage.getItem("hx_last_username")).toBeNull();
});

test("a remembered username is marked as saved and can be cleared", () => {
  window.localStorage.setItem("hx_last_username", "alice");
  renderLogin();
  const field = screen.getByLabelText("用户名");
  expect(field).toHaveAccessibleDescription("已记住的用户名，密码不会保存");

  fireEvent.change(field, { target: { value: "bob" } });
  expect(screen.queryByText("已记住的用户名，密码不会保存")).not.toBeInTheDocument();
  fireEvent.change(field, { target: { value: "alice" } });

  fireEvent.click(screen.getByRole("button", { name: "清除已记住的用户名" }));
  expect(field).toHaveValue("");
  expect(window.localStorage.getItem("hx_last_username")).toBeNull();
  expect(screen.queryByText("已记住的用户名，密码不会保存")).not.toBeInTheDocument();
});

test("no saved hint without a remembered username", () => {
  renderLogin();
  expect(screen.queryByText("已记住的用户名，密码不会保存")).not.toBeInTheDocument();
});
