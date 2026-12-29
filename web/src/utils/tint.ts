import type { CSSProperties } from "react";

/**
 * 调用方给的强调色 -> 徽章底/边/字
 * .agents/notes/implemented/architecture/2026-12-29-web-hx-ui-foundation.md
 */
export function tint(color?: string): CSSProperties | undefined {
  if (!color) return undefined;
  return {
    color,
    borderColor: `color-mix(in oklch, ${color} 25%, transparent)`,
    backgroundColor: `color-mix(in oklch, ${color} 12%, transparent)`,
  };
}
