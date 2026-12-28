/** 接口错误 -> toast 文案 */
export function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
