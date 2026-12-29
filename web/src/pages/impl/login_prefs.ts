/**
 * 只记用户名; 密码从不落盘 (F-FE-04)
 * .agents/notes/implemented/bug-fix/2026-12-29-login-never-stores-password.md
 */
export interface StoredLoginPrefs {
  username: string;
  rememberUsername: boolean;
}

const USERNAME_KEY = "hx_last_username";
const REMEMBER_KEY = "hx_remember_username";
// 旧版 "记住密码" 留下的明文密码与开关
const LEGACY_KEYS = ["hx_password", "hx_remember_password"];

function getStorageValue(key: string): string | null {
  try {
    return window.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function setStorageValue(key: string, value: string): void {
  try {
    window.localStorage?.setItem(key, value);
  } catch {}
}

function removeStorageValue(key: string): void {
  try {
    window.localStorage?.removeItem(key);
  } catch {}
}

export function getStoredPrefs(): StoredLoginPrefs {
  for (const key of LEGACY_KEYS) removeStorageValue(key);
  const rememberUsername = getStorageValue(REMEMBER_KEY) !== "false";
  return {
    username: rememberUsername ? (getStorageValue(USERNAME_KEY) ?? "") : "",
    rememberUsername,
  };
}

export function persistLoginPrefs(username: string, rememberUsername: boolean): void {
  setStorageValue(REMEMBER_KEY, String(rememberUsername));
  if (rememberUsername) setStorageValue(USERNAME_KEY, username);
  else removeStorageValue(USERNAME_KEY);
}

export function forgetStoredUsername(): void {
  removeStorageValue(USERNAME_KEY);
}
