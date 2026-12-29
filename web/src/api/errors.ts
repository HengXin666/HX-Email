const STATUS_MESSAGES: Record<number, string> = {
  400: "请求参数有误",
  401: "身份验证失败",
  403: "没有权限执行此操作",
  404: "请求的内容不存在",
  405: "不支持的操作",
  408: "请求超时，请稍后重试",
  409: "数据冲突，可能已存在同名项",
  413: "提交的内容过大",
  422: "提交的数据格式有误",
  429: "操作过于频繁，请稍后再试",
  500: "服务器内部错误",
  502: "上游服务暂时不可用",
  503: "服务暂时不可用，请稍后再试",
  504: "服务器响应超时",
};

const PYDANTIC_MESSAGES: Record<string, (ctx: Record<string, unknown>) => string> = {
  missing: () => "必填",
  int_parsing: () => "应为整数",
  int_type: () => "应为整数",
  float_parsing: () => "应为数字",
  bool_parsing: () => "应为是/否",
  string_type: () => "应为文本",
  list_type: () => "应为列表",
  json_invalid: () => "不是合法的 JSON",
  string_too_short: (c) => `至少 ${c.min_length} 个字符`,
  string_too_long: (c) => `最多 ${c.max_length} 个字符`,
  greater_than: (c) => `应大于 ${c.gt}`,
  greater_than_equal: (c) => `不能小于 ${c.ge}`,
  less_than: (c) => `应小于 ${c.lt}`,
  less_than_equal: (c) => `不能大于 ${c.le}`,
  enum: (c) => `可选值: ${c.expected}`,
  literal_error: (c) => `可选值: ${c.expected}`,
};

const HAS_CJK = /[\u3400-\u9fff]/;
const LOCATION_ROOTS = new Set(["body", "query", "path", "header"]);

function statusMessage(status: number): string {
  return STATUS_MESSAGES[status] ?? (status >= 500 ? "服务器错误" : "请求失败");
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function formatValidationItem(item: unknown): string | null {
  const record = asRecord(item);
  if (!record) return null;
  const loc = Array.isArray(record.loc) ? record.loc.map(String) : [];
  const field = loc.filter((part, index) => !(index === 0 && LOCATION_ROOTS.has(part))).join(".");
  const type = typeof record.type === "string" ? record.type : "";
  const ctx = asRecord(record.ctx) ?? {};
  const rawMsg = typeof record.msg === "string" ? record.msg.replace(/^Value error, /, "") : "";
  const text = PYDANTIC_MESSAGES[type]?.(ctx) ?? rawMsg;
  if (!text) return null;
  return field ? `${field}: ${text}` : text;
}

/**
 * 把后端错误体转成给人看的中文提示 (FastAPI detail: 字符串 / 校验数组 / 其他).
 * .agents/notes/implemented/bug-fix/2026-12-29-web-api-error-messages.md
 */
export function formatApiError(status: number, body: unknown): string {
  const base = statusMessage(status);
  const detail = asRecord(body)?.detail;
  if (typeof detail === "string" && detail.trim()) {
    const text = detail.trim();
    if (HAS_CJK.test(text)) return text;
    // 纯英文的通用状态短语没有信息量, 只留中文
    if (/^[A-Za-z ]+$/.test(text) && text.split(" ").length <= 4 && status >= 500) return base;
    return `${base}：${text}`;
  }
  if (Array.isArray(detail)) {
    const lines = detail.map(formatValidationItem).filter((line): line is string => !!line);
    if (lines.length > 0) return `${base}：${lines.join("；")}`;
  }
  return base;
}

/** 读取失败响应并抛出中文错误. */
export async function throwApiError(res: Response): Promise<never> {
  const body: unknown = await res.json().catch(() => null);
  throw new Error(formatApiError(res.status, body));
}

export const INVALID_JSON_MESSAGE = "服务器返回了无法解析的数据";
export const EMPTY_BODY_MESSAGE = "服务器没有返回数据";
