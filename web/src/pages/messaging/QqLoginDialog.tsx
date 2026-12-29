import { Alert, AlertDescription } from "@hx/ui/ui/alert";
import { Button } from "@hx/ui/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@hx/ui/ui/dialog";
import { Empty, EmptyDescription, EmptyMedia } from "@hx/ui/ui/empty";
import { Spin } from "@hx/ui/ui/spin";
import type React from "react";
import { IconRefresh, IconZap } from "../../components/icons";
import { useVisiblePolling } from "../../hooks/useVisiblePolling";
import { QqConfigForm } from "./QqConfigForm";
import { isEmbedded, type useQqLogin } from "./useQqLogin";

type LoginState = ReturnType<typeof useQqLogin>;

const EMBEDDED_STEPS: string[] = [
  "系统会自动下载并运行 QQ 协议引擎（首次需联网，之后无需安装任何东西）",
  "安装完成后自动显示二维码，用手机 QQ 扫码即可",
  "如自动下载失败（网络无法访问 Docker Hub 时），可在「高级设置」填写镜像加速源后重试",
];

const EXTERNAL_STEPS: string[] = [
  "在本机或服务器启动 NapCat（默认 WebUI 6099 / API 3000）",
  "确认地址无误后点击「重新检测」",
  "若 NapCat 不在默认地址，展开「高级设置」修改",
];

const SCAN_HINT = "用手机 QQ 扫描下方二维码，登录后本实例即可开始收发消息";

const Waiting: React.FC<{ text: string }> = ({ text }) => (
  <Empty size="compact" aria-busy="true">
    <EmptyMedia>
      <Spin size="md" />
    </EmptyMedia>
    <EmptyDescription>{text}</EmptyDescription>
  </Empty>
);

const Unreachable: React.FC<{ state: LoginState; message: string; embedded: boolean }> = ({
  state,
  message,
  embedded,
}) => (
  <div className="flex flex-col gap-3">
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
    </Alert>
    <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
      {(embedded ? EMBEDDED_STEPS : EXTERNAL_STEPS).map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ol>
    <Button
      variant="link"
      size="sm"
      className="self-start px-0"
      aria-expanded={state.showAdvanced}
      onClick={state.toggleAdvanced}
    >
      {state.showAdvanced
        ? "收起高级设置"
        : embedded
          ? "高级设置（修改引擎端口/地址）"
          : "高级设置（修改 NapCat 地址）"}
    </Button>
    {state.showAdvanced && (
      <QqConfigForm
        embedded={embedded}
        draft={state.draft}
        onChange={state.setDraft}
        saving={state.busy === "save-config"}
        onSave={() => void state.saveConfig()}
      />
    )}
  </div>
);

const QR_POLL_MS = 3000;

const QrPanel: React.FC<{ state: LoginState }> = ({ state }) => {
  useVisiblePolling(state.pollQr, { intervalMs: QR_POLL_MS });
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-center text-xs text-muted-foreground">{SCAN_HINT}</p>
      {state.qrUrl ? (
        <>
          <img
            src={state.qrUrl}
            alt="QQ 登录二维码"
            className="size-72 rounded-lg border bg-card object-contain p-2"
          />
          <Button size="sm" variant="outline" onClick={() => void state.refreshQrNow()}>
            <IconRefresh size={14} />
            刷新二维码
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            二维码失效或无法扫码时，点击上方按钮刷新
          </p>
        </>
      ) : (
        <Waiting text="正在获取二维码..." />
      )}
    </div>
  );
};

const Body: React.FC<{ state: LoginState }> = ({ state }) => {
  const { instance, probe } = state;
  if (instance === null) return null;
  if (state.probing) return <Waiting text="正在检测服务..." />;
  if (isEmbedded(instance)) {
    if (probe?.api_reachable) return <QrPanel state={state} />;
    const message =
      state.busy === "engine-start"
        ? "正在下载并启动内置引擎（首次需联网下载，可能需几分钟）..."
        : (probe?.message ?? "内置引擎尚未启动");
    return <Unreachable state={state} message={message} embedded />;
  }
  if (probe?.webui_reachable) {
    return (
      <div className="flex flex-col items-center gap-3">
        <p className="text-center text-xs text-muted-foreground">{SCAN_HINT}</p>
        <iframe
          title="NapCat 登录二维码"
          src={instance.config.webui_url}
          className="h-80 w-full rounded-lg border bg-card"
        />
      </div>
    );
  }
  return (
    <Unreachable state={state} message={probe?.message ?? "NapCat 服务不可达"} embedded={false} />
  );
};

const BusyIcon: React.FC<{ on: boolean; icon: React.ReactNode }> = ({ on, icon }) =>
  on ? <Spin size="sm" /> : <>{icon}</>;

const Footer: React.FC<{ state: LoginState }> = ({ state }) => {
  const { instance, probe, busy } = state;
  if (instance === null) return null;
  const closeButton = (
    <Button size="sm" variant="ghost" onClick={state.close}>
      关闭
    </Button>
  );
  const loginButton = (
    <Button size="sm" disabled={busy === "login-status"} onClick={() => void state.confirmLogin()}>
      <BusyIcon on={busy === "login-status"} icon={<IconRefresh size={14} />} />
      我已扫码，完成登录
    </Button>
  );
  if (isEmbedded(instance)) {
    return probe?.api_reachable ? (
      <>
        {closeButton}
        {loginButton}
        <Button
          size="sm"
          variant="destructive"
          disabled={busy === "engine-stop"}
          onClick={() => void state.stopEngine()}
        >
          <BusyIcon on={busy === "engine-stop"} icon={<IconZap size={14} />} />
          停止引擎
        </Button>
      </>
    ) : (
      <>
        {closeButton}
        <Button
          size="sm"
          disabled={busy === "engine-start"}
          onClick={() => void state.startEngine()}
        >
          <BusyIcon on={busy === "engine-start"} icon={<IconZap size={14} />} />
          启动内置引擎
        </Button>
      </>
    );
  }
  if (probe?.webui_reachable) {
    return (
      <>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => window.open(instance.config.webui_url, "_blank", "noopener,noreferrer")}
        >
          新窗口打开
        </Button>
        {loginButton}
      </>
    );
  }
  return (
    <>
      {closeButton}
      <Button size="sm" disabled={state.probing} onClick={state.reprobe}>
        <BusyIcon on={state.probing} icon={<IconRefresh size={14} />} />
        重新检测
      </Button>
    </>
  );
};

/** 扫码登录 QQ: 内置引擎显示二维码, 外部 NapCat 嵌 WebUI */
export const QqLoginDialog: React.FC<{ state: LoginState }> = ({ state }) => (
  <Dialog open={state.instance !== null} onOpenChange={(open) => !open && state.close()}>
    <DialogContent
      className="max-h-[calc(100vh-2rem)] overflow-y-auto"
      aria-describedby={undefined}
    >
      <DialogHeader>
        <DialogTitle>扫描二维码登录 QQ</DialogTitle>
      </DialogHeader>
      <Body state={state} />
      <DialogFooter>
        <Footer state={state} />
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
