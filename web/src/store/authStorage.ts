import type { User } from "../types";

function read(key: string): string | null {
  try {
    return window.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage?.setItem(key, value);
  } catch {}
}

function remove(key: string): void {
  try {
    window.localStorage?.removeItem(key);
  } catch {}
}

export function getStoredToken(): string | null {
  return read("hx_token");
}

export function getStoredUser(): User | null {
  const raw = read("hx_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string): void {
  write("hx_token", token);
}

export function setStoredUser(user: User): void {
  write("hx_user", JSON.stringify(user));
  write("hx_last_username", user.username);
}

export function clearStoredToken(): void {
  remove("hx_token");
  remove("hx_user");
}

export function suppressStoredAutoLogin(): void {
  write("hx_auto_login", "false");
}
