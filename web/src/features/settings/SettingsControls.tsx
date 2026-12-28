import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@hx/ui/ui/card";
import { Field } from "@hx/ui/ui/field";
import { Switch } from "@hx/ui/ui/switch";
import type React from "react";
import type { TestOutcome } from "./types";

interface SettingsSectionProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
}

/**
 * 设置页每一块: Card + 标题/说明/右上操作
 * .agents/notes/implemented/feature/2026-12-29-web-settings-hx-ui.md
 */
export const SettingsSection: React.FC<SettingsSectionProps> = ({
  title,
  description,
  icon,
  action,
  className,
  contentClassName = "max-w-xl space-y-4",
  children,
}) => (
  <Card className={className}>
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        {icon}
        {title}
      </CardTitle>
      {description && <CardDescription>{description}</CardDescription>}
      {action && <CardAction>{action}</CardAction>}
    </CardHeader>
    <CardContent className={contentClassName}>{children}</CardContent>
  </Card>
);

export const TestResult: React.FC<{ result: TestOutcome | null }> = ({ result }) => {
  if (!result) return null;
  return (
    <Alert variant={result.success ? "success" : "destructive"}>
      <AlertDescription className="break-all">{result.message}</AlertDescription>
    </Alert>
  );
};

interface ToggleRowProps {
  label: string;
  description?: React.ReactNode;
  enabled: boolean;
  onChange: (isEnabled: boolean) => void;
  disabled?: boolean;
}

export const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  enabled,
  onChange,
  disabled,
}) => (
  <Field orientation="horizontal" label={label} description={description} disabled={disabled}>
    <Switch checked={enabled} onCheckedChange={onChange} />
  </Field>
);

const TONE_CLASS = {
  default: "text-foreground",
  muted: "text-muted-foreground",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
} as const;

export type StatusTone = keyof typeof TONE_CLASS;

interface StatusRowProps {
  icon: React.FC<{ size?: number; className?: string }>;
  label: string;
  value: React.ReactNode;
  tone?: StatusTone;
}

export const StatusRow: React.FC<StatusRowProps> = ({
  icon: Icon,
  label,
  value,
  tone = "default",
}) => (
  <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2">
    <dt className="flex items-center gap-2 text-sm">
      <Icon size={12} className="text-muted-foreground" /> {label}
    </dt>
    <dd className={`min-w-0 truncate text-xs ${TONE_CLASS[tone]}`}>{value}</dd>
  </div>
);
