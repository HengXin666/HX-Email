import type { PatrolStreamEvent, SSERefreshEvent } from "../types";

// 按 token 去重: 同 token 并发 401 只登出一次, 重新登录后的新 token 仍能再登出
let expiredToken: string | null = null;

function getStoredToken(): string | null {
  try {
    return window.localStorage?.getItem("hx_token") ?? null;
  } catch {
    return null;
  }
}

function handleSessionExpired(token: string): void {
  if (expiredToken === token) return;
  expiredToken = token;
  try {
    window.sessionStorage?.setItem("hx_session_expired", "1");
  } catch {
    // sessionStorage may be unavailable
  }
  try {
    window.dispatchEvent(new CustomEvent("auth:session-expired"));
  } catch {
    // event dispatch may fail in test environments
  }
}

const API_BASE = "/api/v1";

function isNetworkFailure(error: unknown): boolean {
  return error instanceof TypeError || error instanceof DOMException;
}

function networkErrorMessage(): string {
  return "无法连接服务器，请确认后端服务已启动并且网络连接正常";
}

async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(API_BASE + path, init);
  } catch (error) {
    if (isNetworkFailure(error)) {
      throw new Error(networkErrorMessage());
    }
    throw error;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };
  // Default to JSON unless the caller picked a body type of its own.
  if (!("Content-Type" in headers)) {
    headers["Content-Type"] = "application/json";
  }
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await apiFetch(path, { ...init, headers });
  if (res.status === 401 && token) {
    handleSessionExpired(token);
    throw new Error("登录已过期，请重新登录");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    throw new Error(msg || "请求失败");
  }
  if (res.status === 204) return null as T;
  try {
    return await res.json();
  } catch {
    const text = await res.text().catch(() => "");
    throw new Error(`Invalid JSON response (status ${res.status}): ${text.slice(0, 200)}`);
  }
}

async function requestText(path: string, init: RequestInit = {}): Promise<string> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await apiFetch(path, { ...init, headers });
  if (res.status === 401 && token) {
    handleSessionExpired(token);
    throw new Error("登录已过期，请重新登录");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    throw new Error(msg || "请求失败");
  }
  return res.text();
}

async function requestBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await apiFetch(path, { ...init, headers });
  if (res.status === 401 && token) {
    handleSessionExpired(token);
    throw new Error("登录已过期，请重新登录");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    throw new Error(msg || "请求失败");
  }
  return res.blob();
}

function parseRefreshEvent(record: string): SSERefreshEvent | null {
  const lines: string[] = record.split("\n");
  const eventLine: string | undefined = lines.find((line: string) => line.startsWith("event:"));
  const eventType: string = eventLine?.slice(6).trim() ?? "";
  if (eventType !== "start" && eventType !== "progress" && eventType !== "complete") {
    return null;
  }
  const dataText: string = lines
    .filter((line: string) => line.startsWith("data:"))
    .map((line: string) => line.slice(5).trimStart())
    .join("\n");
  if (!dataText) return null;
  try {
    const data: unknown = JSON.parse(dataText);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    return { ...(data as Record<string, unknown>), type: eventType } as SSERefreshEvent;
  } catch {
    return null;
  }
}

async function streamRefresh(
  url: string,
  body?: object,
  onProgress?: (e: SSERefreshEvent) => void,
): Promise<void> {
  const token = getStoredToken();
  const res = await apiFetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && token) {
    handleSessionExpired(token);
    throw new Error("登录已过期，请重新登录");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    throw new Error(msg || "请求失败");
  }
  const reader = res.body?.getReader();
  if (!reader) throw new Error("No response body");
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
    }
    if (done) {
      buffer += decoder.decode();
    }
    buffer = buffer.replace(/\r\n/g, "\n");
    const records: string[] = buffer.split("\n\n");
    buffer = records.pop() ?? "";
    for (const record of records) {
      const event: SSERefreshEvent | null = parseRefreshEvent(record);
      if (event) onProgress?.(event);
    }
    if (!done) continue;
    const finalEvent: SSERefreshEvent | null = parseRefreshEvent(buffer.trim());
    if (finalEvent) onProgress?.(finalEvent);
    break;
  }
}

function parsePatrolEvent(record: string): PatrolStreamEvent | null {
  const lines: string[] = record.split("\n");
  const eventLine: string | undefined = lines.find((line: string) => line.startsWith("event:"));
  const eventType: string = eventLine?.slice(6).trim() ?? "";
  if (
    eventType !== "start" &&
    eventType !== "progress" &&
    eventType !== "complete" &&
    eventType !== "status"
  ) {
    return null;
  }
  const dataText: string = lines
    .filter((line: string) => line.startsWith("data:"))
    .map((line: string) => line.slice(5).trimStart())
    .join("\n");
  if (!dataText) return null;
  try {
    const data: unknown = JSON.parse(dataText);
    if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
    return { ...(data as Record<string, unknown>), type: eventType } as PatrolStreamEvent;
  } catch {
    return null;
  }
}

/**
 * 订阅持久化巡检事件流 (SSE)。
 *
 * 巡检在服务端后台线程执行, 本订阅在连接断开 (页面刷新/网络抖动) 后自动重连,
 * 服务端会回放缓冲事件补全进度; 巡检进入终态后服务端关闭流, 订阅随之结束。
 */
async function subscribePatrol(onEvent: (event: PatrolStreamEvent) => void): Promise<void> {
  let retries = 0;
  for (;;) {
    const token = getStoredToken();
    const res = await apiFetch("/email-accounts/patrol/stream", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 && token) {
      handleSessionExpired(token);
      throw new Error("登录已过期，请重新登录");
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      const msg = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
      throw new Error(msg || "请求失败");
    }
    const reader = res.body?.getReader();
    if (!reader) throw new Error("No response body");
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (value) {
        buffer += decoder.decode(value, { stream: true });
      }
      if (done) {
        buffer += decoder.decode();
      }
      buffer = buffer.replace(/\r\n/g, "\n");
      const records: string[] = buffer.split("\n\n");
      buffer = records.pop() ?? "";
      for (const record of records) {
        const event: PatrolStreamEvent | null = parsePatrolEvent(record);
        if (event) onEvent(event);
      }
      if (!done) continue;
      const finalEvent: PatrolStreamEvent | null = parsePatrolEvent(buffer.trim());
      if (finalEvent) onEvent(finalEvent);
      break;
    }
    // 流被服务端关闭: 巡检应已终态; 若仍是运行中 (异常断开) 则稍后重连
    const snapshot = await request<{ status: string }>("/email-accounts/patrol/status");
    const runningStates = new Set(["starting", "running", "paused", "stopping"]);
    if (!runningStates.has(snapshot.status)) return;
    retries += 1;
    await new Promise((resolve) => setTimeout(resolve, Math.min(1000 * retries, 3000)));
  }
}

export { API_BASE, request, requestBlob, requestText, streamRefresh, subscribePatrol };
