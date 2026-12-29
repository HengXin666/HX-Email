import { useApp } from "../store/AppContext";
import { useVisiblePolling } from "./useVisiblePolling";

/**
 * 分组凭证状态索引的轻量轮询: 只在标签页可见时拉 /groups/token-status, 回到前台立刻补一次.
 * 本地变更已经由 context 即时刷新, 这里只兜外部变化 (其他会话, API 巡检, 导入).
 */
export function useGroupTokenStatusPolling(intervalMs = 20000): void {
  const { refreshGroupTokenStatus } = useApp();
  useVisiblePolling(() => void refreshGroupTokenStatus(), { intervalMs });
}
