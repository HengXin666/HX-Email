import { Badge } from "@hx/ui/ui/badge";
import { Button } from "@hx/ui/ui/button";
import { ConfirmDialog } from "@hx/ui/ui/confirm-dialog";
import { Empty, EmptyDescription } from "@hx/ui/ui/empty";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "@hx/ui/ui/item";
import { Skeleton } from "@hx/ui/ui/skeleton";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { IconDownload, IconEdit, IconPlus, IconTrash, IconUpload } from "../../../components/icons";
import type { PlatformRule, PlatformRuleInput } from "../../../types";
import { RuleForm } from "./RuleForm";
import { RuleImportPanel } from "./RuleImportPanel";
import {
  EMPTY_FORM,
  errorText,
  FIELD_OPTIONS,
  patternsOf,
  ruleToForm,
  TYPE_OPTIONS,
} from "./recognitionModel";

type Editing = { id: number | null; form: PlatformRuleInput } | null;

/** 识别规则: 列表, 新建/编辑, 导入导出 */
export const RecognitionRules: React.FC = () => {
  const [rules, setRules] = useState<PlatformRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [showImport, setShowImport] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      setRules(await api.listRules());
    } catch (error: unknown) {
      toast.error(errorText(error, "加载规则失败"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleSave = async (payload: PlatformRuleInput): Promise<void> => {
    try {
      if (editing?.id != null) {
        await api.updateRule(editing.id, payload);
        toast.success("规则已更新");
      } else {
        await api.createRule(payload);
        toast.success("规则已创建");
      }
      setEditing(null);
      await loadRules();
    } catch (error: unknown) {
      toast.error(errorText(error, "保存规则失败"));
    }
  };

  const handleDelete = async (id: number): Promise<void> => {
    try {
      await api.deleteRule(id);
      toast.success("规则已删除");
      await loadRules();
    } catch (error: unknown) {
      toast.error(errorText(error, "删除规则失败"));
    }
  };

  const handleExport = async (): Promise<void> => {
    try {
      const rulesJson = await api.exportRules();
      const blob = new Blob([JSON.stringify(rulesJson, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `platform-rules-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success(`已导出 ${rulesJson.length} 条规则`);
    } catch (error: unknown) {
      toast.error(errorText(error, "导出失败"));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          自定义规则优先匹配；一个平台可配多个域名/模式（每行一个），支持导入导出分享
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => void handleExport()}>
            <IconDownload size={12} /> 导出
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={showImport}
            onClick={() => setShowImport((value) => !value)}
          >
            <IconUpload size={12} /> 导入
          </Button>
          <Button
            size="sm"
            variant="outline"
            aria-expanded={editing !== null}
            onClick={() => setEditing(editing ? null : { id: null, form: EMPTY_FORM })}
          >
            <IconPlus size={12} /> {editing ? "收起" : "添加规则"}
          </Button>
        </div>
      </div>

      {showImport && (
        <RuleImportPanel
          onImported={() => {
            setShowImport(false);
            void loadRules();
          }}
        />
      )}

      {editing && (
        <RuleForm
          key={editing.id ?? "new"}
          initial={editing.form}
          isEditing={editing.id !== null}
          onCancel={() => setEditing(null)}
          onSave={handleSave}
        />
      )}

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : rules.length === 0 ? (
        <Empty size="compact">
          <EmptyDescription>暂无识别规则，添加规则后可一键识别历史邮件</EmptyDescription>
        </Empty>
      ) : (
        <ItemGroup className="gap-2">
          {rules.map((rule) => (
            <Item key={rule.id} variant="outline" size="sm">
              <ItemContent>
                <ItemTitle className="gap-2">
                  {rule.platform_name}
                  <Badge variant="outline" dot={rule.enabled ? "success" : "muted"}>
                    {rule.enabled ? "启用" : "停用"}
                  </Badge>
                </ItemTitle>
                <ItemDescription>
                  {rule.name || "(未命名)"} ·{" "}
                  {FIELD_OPTIONS.find((o) => o.value === rule.match_field)?.label} ·{" "}
                  {TYPE_OPTIONS.find((o) => o.value === rule.match_type)?.label} ·{" "}
                  <span className="font-mono">{patternsOf(rule).join("、")}</span>
                </ItemDescription>
              </ItemContent>
              <ItemActions reveal="always">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="编辑规则"
                  title="编辑规则"
                  onClick={() => setEditing({ id: rule.id, form: ruleToForm(rule) })}
                >
                  <IconEdit size={13} />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="删除规则"
                  title="删除规则"
                  onClick={() => setDeleteId(rule.id)}
                >
                  <IconTrash size={13} />
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}

      <ConfirmDialog
        open={deleteId !== null}
        title="确定删除该识别规则？"
        tone="destructive"
        confirmLabel="删除"
        onConfirm={async () => {
          if (deleteId !== null) await handleDelete(deleteId);
          setDeleteId(null);
        }}
        onOpenChange={(open) => {
          if (!open) setDeleteId(null);
        }}
      />
    </div>
  );
};
