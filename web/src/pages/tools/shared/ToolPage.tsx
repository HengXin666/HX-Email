import type React from "react";
import { Topbar } from "../../../components/layout";

interface ToolPageProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** 工具页外壳: 页头 + 可滚动正文 */
export const ToolPage: React.FC<ToolPageProps> = ({ title, subtitle, actions, children }) => (
  <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
    <Topbar title={title} subtitle={subtitle} actions={actions} />
    <div className="flex-1 overflow-auto p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-5">{children}</div>
    </div>
  </div>
);
