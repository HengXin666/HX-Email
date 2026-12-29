export function errorMessage(err: unknown, fallback = "操作失败"): string {
  return err instanceof Error && err.message ? err.message : fallback;
}
