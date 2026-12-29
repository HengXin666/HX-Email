import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../api/client";
import { IconCheck, IconLink, IconPlus } from "../../../components/icons";
import { useApp } from "../../../store/AppContext";
import type { Tag, UsableEmail } from "../../../types";
import { tint } from "../../../utils/tint";
import { OUTLOOK_ALIAS_MANAGE_URL } from "../constants";
import { errorMessage } from "../model/errors";
import { AliasChips } from "../parts";

interface AliasEditorProps {
  email: UsableEmail;
  aliases: UsableEmail[];
  isOutlook: boolean;
}

export function AliasEditor({ email, aliases, isOutlook }: AliasEditorProps): React.JSX.Element {
  const { addAlias, refreshAccounts, refreshEmails } = useApp();
  const [newAlias, setNewAlias] = useState("");

  const handleAdd = async (): Promise<void> => {
    if (!newAlias) return;
    if (!email.email_account_id) {
      toast.error("该邮箱没有关联的账户");
      return;
    }
    try {
      await addAlias(email.email_account_id, newAlias);
      toast.success("别名已添加");
      setNewAlias("");
      refreshAccounts();
      refreshEmails();
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="space-y-2 border-t pt-4">
      <Field
        label="别名邮箱"
        aside={
          isOutlook && (
            <a
              href={OUTLOOK_ALIAS_MANAGE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
            >
              <IconLink size={11} />
              设置别名邮箱
            </a>
          )
        }
      >
        <div className="flex gap-2">
          <Input
            value={newAlias}
            onChange={(e) => setNewAlias(e.target.value)}
            placeholder="alias@domain.com"
            className="flex-1"
          />
          <Button variant="outline" onClick={() => void handleAdd()} disabled={!newAlias}>
            <IconPlus size={12} /> 添加
          </Button>
        </div>
      </Field>
      <AliasChips aliases={aliases} />
    </div>
  );
}

interface TagEditorProps {
  tags: Tag[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
  onCreated: (tag: Tag) => void;
}

export function TagEditor({
  tags,
  selectedIds,
  onChange,
  onCreated,
}: TagEditorProps): React.JSX.Element {
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (): Promise<void> => {
    const trimmed: string = name.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      onCreated(await api.createTag(trimmed));
      setName("");
      toast.success("标签已创建");
    } catch (err: unknown) {
      toast.error(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2">
      <Field label="标签">
        <div className="flex gap-2">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              void handleCreate();
            }}
            placeholder="输入新标签名称"
            className="flex-1"
          />
          <Button
            variant="outline"
            onClick={() => void handleCreate()}
            disabled={!name.trim() || creating}
          >
            {creating && <Spin size="sm" />}
            <IconPlus size={12} /> 新建
          </Button>
        </div>
      </Field>
      <div className="flex flex-wrap gap-1.5">
        {tags.length === 0 && (
          <div className="text-xs text-muted-foreground">暂无标签，输入名称后新建。</div>
        )}
        {tags.map((t: Tag) => {
          const active: boolean = selectedIds.includes(t.id);
          return (
            <button
              type="button"
              key={t.id}
              aria-pressed={active}
              onClick={() =>
                onChange(active ? selectedIds.filter((x) => x !== t.id) : [...selectedIds, t.id])
              }
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:border-ring"
              style={active ? tint(t.color) : undefined}
            >
              {active && <IconCheck size={11} />}
              {t.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}
