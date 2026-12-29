import type { TokenConfig } from "../../../types";

export type TokenToolTab = "guide" | "page-token" | "api-doc" | "account-stats";
export type TokenProvider = "microsoft" | "google";

export const SCOPE_PRESETS = {
  graph: [
    "offline_access",
    "https://graph.microsoft.com/Mail.Read",
    "https://graph.microsoft.com/Mail.Send",
  ],
  imap: ["offline_access", "https://outlook.office.com/IMAP.AccessAsUser.All"],
};

export const DEFAULT_CONFIG: TokenConfig = {
  client_id: "",
  redirect_uri: "",
  scope: SCOPE_PRESETS.graph.join(" "),
  tenant: "consumers",
  prompt_consent: true,
  mode: "graph",
};

const TAB_IDS: TokenToolTab[] = ["guide", "page-token", "api-doc", "account-stats"];
const TAB_STORAGE_KEY = "hx_token_tool_active_tab";
const PROVIDER_STORAGE_KEY = "hx_token_tool_provider";

export const defaultRedirectUri = (): string => `${window.location.origin}/token-tool/callback`;

export const parseScopes = (value: string): string[] =>
  value
    .split(/[\s,;]+/)
    .map((item) => item.trim())
    .filter(Boolean);

/** offline_access 必须保留, 否则拿不到长期 refresh_token */
export const normalizeScope = (value: string): string => {
  const tokens = new Set(parseScopes(value));
  tokens.add("offline_access");
  return Array.from(tokens).join(" ");
};

export const normalizeConfig = (remote: TokenConfig): TokenConfig => ({
  ...remote,
  redirect_uri: remote.redirect_uri || defaultRedirectUri(),
  scope: normalizeScope(remote.scope || DEFAULT_CONFIG.scope),
  tenant: "consumers",
  mode: remote.mode === "imap" ? "imap" : "graph",
});

const readStorage = (key: string): string | null => {
  try {
    return window.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

const writeStorage = (key: string, value: string): void => {
  try {
    window.localStorage?.setItem(key, value);
  } catch {}
};

/** 查询串优先, 否则回落到上次停留 (localStorage) */
export const resolveTab = (fromQuery: string): TokenToolTab => {
  const value = fromQuery || readStorage(TAB_STORAGE_KEY) || "";
  return TAB_IDS.includes(value as TokenToolTab) ? (value as TokenToolTab) : "guide";
};

export const resolveProvider = (fromQuery: string): TokenProvider =>
  (fromQuery || readStorage(PROVIDER_STORAGE_KEY)) === "google" ? "google" : "microsoft";

export const rememberTab = (tab: TokenToolTab): void => writeStorage(TAB_STORAGE_KEY, tab);
export const rememberProvider = (provider: TokenProvider): void =>
  writeStorage(PROVIDER_STORAGE_KEY, provider);

export const errorMessage = (err: unknown, fallback = "操作失败"): string =>
  (err as { message?: string } | null)?.message || fallback;
