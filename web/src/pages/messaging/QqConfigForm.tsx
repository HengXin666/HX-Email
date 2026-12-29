import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import type { QqConfigDraft } from "./useQqLogin";

type Key = keyof QqConfigDraft;

const FIELDS: Record<Key, { label: string; placeholder: string }> = {
  webui_url: { label: "NapCat WebUI 地址（二维码）", placeholder: "http://127.0.0.1:6099/webui" },
  api_base_url: { label: "OneBot API 地址", placeholder: "http://127.0.0.1:3000" },
  proxy_url: { label: "代理地址（留空则使用系统默认代理）", placeholder: "http://127.0.0.1:7890" },
  sign_url: {
    label: "签名服务器 sign_url（留空自动使用官方）",
    placeholder: "https://sign.lagrangecore.org/api/sign/46494",
  },
  engine_mirror: {
    label: "引擎镜像源（可选；Docker Hub 不可达时填加速源，如 docker.m.daocloud.io）",
    placeholder: "docker.m.daocloud.io",
  },
};

// 内置引擎时 webui_url 是事件回调地址
const EMBEDDED_WEBUI = {
  label: "事件回调地址（可选）",
  placeholder: "http://127.0.0.1:8000/api/v1/messaging/events/qq",
};

const EMBEDDED_KEYS: Key[] = [
  "api_base_url",
  "webui_url",
  "proxy_url",
  "sign_url",
  "engine_mirror",
];
const EXTERNAL_KEYS: Key[] = ["webui_url", "api_base_url", "sign_url"];

interface Props {
  embedded: boolean;
  draft: QqConfigDraft;
  onChange: (next: QqConfigDraft) => void;
  saving: boolean;
  onSave: () => void;
}

/** 高级设置: 内置引擎与外部 NapCat 各自的地址字段 */
export const QqConfigForm: React.FC<Props> = ({ embedded, draft, onChange, saving, onSave }) => (
  <form
    className="grid grid-cols-1 gap-2"
    onSubmit={(event) => {
      event.preventDefault();
      onSave();
    }}
  >
    {(embedded ? EMBEDDED_KEYS : EXTERNAL_KEYS).map((key) => {
      const meta = embedded && key === "webui_url" ? EMBEDDED_WEBUI : FIELDS[key];
      return (
        <Field key={key} label={meta.label}>
          <Input
            placeholder={meta.placeholder}
            value={draft[key]}
            onChange={(event) => onChange({ ...draft, [key]: event.target.value })}
          />
        </Field>
      );
    })}
    <Button type="submit" size="sm" disabled={saving}>
      {saving && <Spin size="sm" />}
      保存并重新检测
    </Button>
  </form>
);
