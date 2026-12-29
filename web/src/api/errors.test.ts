import { afterEach, describe, expect, it, vi } from "vitest";
import { request } from "./core";
import { formatApiError } from "./errors";

describe("formatApiError", () => {
  it("replaces a bare English 500 status phrase with Chinese", () => {
    expect(formatApiError(500, { detail: "Internal Server Error" })).toBe("服务器内部错误");
    expect(formatApiError(502, null)).toBe("上游服务暂时不可用");
  });

  it("keeps a Chinese detail as is", () => {
    expect(formatApiError(409, { detail: "分组名称已存在" })).toBe("分组名称已存在");
  });

  it("prefixes an English detail with the Chinese status meaning", () => {
    expect(formatApiError(404, { detail: "Usable email not found" })).toBe(
      "请求的内容不存在：Usable email not found",
    );
  });

  it("formats pydantic 422 errors per field instead of raw JSON", () => {
    const body = {
      detail: [
        { loc: ["body", "name"], msg: "Field required", type: "missing" },
        {
          loc: ["query", "limit"],
          msg: "Input should be less than or equal to 1000",
          type: "less_than_equal",
          ctx: { le: 1000 },
        },
        { loc: ["body"], msg: "Value error, bad host", type: "value_error" },
      ],
    };
    expect(formatApiError(422, body)).toBe(
      "提交的数据格式有误：name: 必填；limit: 不能大于 1000；bad host",
    );
  });
});

describe("request errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("throws the formatted Chinese message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Internal Server Error", { status: 500 })),
    );
    await expect(request("/groups")).rejects.toThrow("服务器内部错误");
  });

  it("says Chinese when a 2xx body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>", { status: 200 })),
    );
    await expect(request("/groups")).rejects.toThrow("服务器返回了无法解析的数据");
  });
});
