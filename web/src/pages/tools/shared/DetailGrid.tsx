import type React from "react";

/** 详情抽屉里的键值网格 */
export const DetailGrid: React.FC<{
  items: ReadonlyArray<{ label: string; value: React.ReactNode; wide?: boolean; mono?: boolean }>;
}> = ({ items }) => (
  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
    {items.map((item) => (
      <div key={item.label} className={item.wide ? "col-span-2" : undefined}>
        <dt className="text-xs text-muted-foreground">{item.label}</dt>
        <dd className={`mt-0.5 break-all text-sm ${item.mono ? "font-mono" : ""}`}>{item.value}</dd>
      </div>
    ))}
  </dl>
);
