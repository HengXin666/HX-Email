import { Card, CardContent, CardHeader, CardTitle } from "@hx/ui/ui/card";
import { CopyField } from "@hx/ui/ui/copy-field";
import { Steps } from "@hx/ui/ui/steps";
import type React from "react";
import { toast } from "sonner";

interface DocCardProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const DocCard: React.FC<DocCardProps> = ({ icon, title, className, children }) => (
  <Card className={className}>
    <CardHeader>
      <CardTitle className="flex items-center gap-2 text-sm">
        {icon}
        {title}
      </CardTitle>
    </CardHeader>
    <CardContent className="space-y-4">{children}</CardContent>
  </Card>
);

export interface GuideStep {
  title: string;
  body: React.ReactNode;
}

export const GuideSteps: React.FC<{
  steps: GuideStep[];
  orientation?: "horizontal" | "vertical";
}> = ({ steps, orientation = "vertical" }) => (
  <Steps
    orientation={orientation}
    items={steps.map((step) => ({ title: step.title, description: step.body, status: "todo" }))}
  />
);

/** 接口示例: 只读多行, 带复制 */
export const CodeSample: React.FC<{ label: string; code: string }> = ({ label, code }) => (
  <CopyField
    label={label}
    value={code}
    multiline
    maxHeight={420}
    variant="muted"
    wrap="anywhere"
    onCopy={() => toast.success(`${label}已复制`)}
  />
);
