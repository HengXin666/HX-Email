import type {
  PlatformRule,
  PlatformRuleInput,
  RuleMatchField,
  RuleMatchType,
} from "../../../types";

export const FIELD_OPTIONS: Array<{ value: RuleMatchField; label: string }> = [
  { value: "domain", label: "发件人域名" },
  { value: "from", label: "发件人邮箱" },
  { value: "subject", label: "主题" },
  { value: "body", label: "正文" },
];

export const TYPE_OPTIONS: Array<{ value: RuleMatchType; label: string }> = [
  { value: "contains", label: "包含" },
  { value: "exact", label: "精确" },
  { value: "regex", label: "正则" },
];

export const EMPTY_FORM: PlatformRuleInput = {
  name: "",
  match_field: "domain",
  match_type: "contains",
  patterns: [],
  platform_name: "",
  enabled: true,
};

export function patternsOf(rule: PlatformRule): string[] {
  if (rule.patterns && rule.patterns.length > 0) return rule.patterns;
  return rule.pattern ? [rule.pattern] : [];
}

export function ruleToForm(rule: PlatformRule): PlatformRuleInput {
  return {
    name: rule.name,
    match_field: rule.match_field,
    match_type: rule.match_type,
    patterns: patternsOf(rule),
    platform_name: rule.platform_name,
    enabled: rule.enabled,
  };
}

export const errorText = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;
