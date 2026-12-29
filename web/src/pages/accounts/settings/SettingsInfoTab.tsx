import { Checkbox } from "@hx/ui/ui/checkbox";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { OptionSelect } from "@hx/ui/ui/option-select";
import { Textarea } from "@hx/ui/ui/textarea";
import { useApp } from "../../../store/AppContext";
import type { Group, UsableEmail } from "../../../types";
import { formatDateTimeFull, formatRelativeTime } from "../../../utils/time";
import { getAccountAliases } from "../model/emails";
import { AliasEditor, TagEditor } from "./AliasTagEditors";
import type { EmailSettingsState } from "./useEmailSettings";

function TimeInfoRow({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}): React.JSX.Element {
  const relative: string = value ? formatRelativeTime(value) : "";
  return (
    <div className="flex items-baseline justify-between gap-2 text-xs">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="truncate text-right" title={relative ? `${label}：${relative}` : undefined}>
        {value ? formatDateTimeFull(value) : "未记录"}
      </dd>
    </div>
  );
}

export function SettingsInfoTab({
  state,
  email,
}: {
  state: EmailSettingsState;
  email: UsableEmail;
}): React.JSX.Element {
  const { groups } = useApp();
  const { form, patch, account } = state;
  const addressChanged: boolean =
    form.primaryAddress.trim().toLowerCase() !== email.address.toLowerCase();

  return (
    <div className="space-y-4">
      <div className="space-y-1.5 rounded-md border bg-muted px-3 py-2.5">
        <div className="text-xs font-medium text-muted-foreground">账号时间信息</div>
        <dl className="space-y-1.5">
          <TimeInfoRow label="首次导入" value={account?.created_at} />
          <TimeInfoRow label="最近更新邮件" value={account?.last_fetch_at} />
          <TimeInfoRow label="最近刷新凭证" value={account?.last_refresh_at} />
          <TimeInfoRow label="刷新凭证失败" value={account?.refresh_failed_at} />
        </dl>
      </div>

      {email.kind === "primary" ? (
        <Field
          label="邮箱地址"
          description={
            addressChanged && (
              <span className="text-warning">
                修改主地址后，旧 OAuth Token 将失效，需要重新授权。
              </span>
            )
          }
        >
          <Input
            type="email"
            value={form.primaryAddress}
            onChange={(e) => patch({ primaryAddress: e.target.value })}
            placeholder="name@example.com"
          />
        </Field>
      ) : (
        <div className="rounded-md border bg-muted px-3 py-2">
          <div className="text-xs text-muted-foreground">别名邮箱</div>
          <div className="font-mono text-sm">{email.address}</div>
        </div>
      )}

      <Field label="备注名称">
        <Input
          value={form.label}
          onChange={(e) => patch({ label: e.target.value })}
          placeholder="例如：主邮箱"
        />
      </Field>
      <Field label="账号备注">
        <Textarea
          value={form.remark}
          onChange={(e) => patch({ remark: e.target.value })}
          placeholder="添加账号备注信息…"
          rows={3}
        />
      </Field>
      <Field label="分组">
        <OptionSelect<number | "">
          value={form.groupId}
          onValueChange={(groupId) => patch({ groupId })}
          options={[
            { value: "", label: "无分组" },
            ...groups.map((g: Group) => ({ value: g.id, label: g.name })),
          ]}
        />
      </Field>

      <div className="space-y-3">
        {email.email_account_id ? (
          <Field
            orientation="horizontal"
            title={state.poolLoaded ? undefined : "正在检测邮箱池状态…"}
            label={form.inPool ? "已加入邮箱池" : "加入邮箱池"}
          >
            <Checkbox
              checked={form.inPool}
              onCheckedChange={(s) => patch({ inPool: s === true })}
              disabled={!state.poolLoaded}
            />
          </Field>
        ) : (
          <div className="text-sm text-muted-foreground">无关联账户，不能加入邮箱池</div>
        )}
        <Field orientation="horizontal" label="新邮件通知与转发">
          <Checkbox
            checked={form.notify}
            onCheckedChange={(s) => void state.toggleNotify(s === true)}
          />
        </Field>
      </div>

      <AliasEditor
        email={email}
        aliases={getAccountAliases(account)}
        isOutlook={account?.provider === "outlook"}
      />
      <TagEditor
        tags={state.availableTags}
        selectedIds={form.tagIds}
        onChange={(tagIds: number[]) => patch({ tagIds })}
        onCreated={state.addTag}
      />
    </div>
  );
}
