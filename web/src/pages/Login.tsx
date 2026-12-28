import { Button } from "@hx/ui/ui/button";
import { Field } from "@hx/ui/ui/field";
import { Input } from "@hx/ui/ui/input";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import slidingBack from "../assets/sliding-back.jpg";
import slidingForm from "../assets/sliding-form.png";
import { useApp } from "../store/AppContext";
import { AuthPanel, AuthPanelSlider, CheckOption } from "./impl/LoginControls";
import { getStoredPrefs, persistLoginPrefs } from "./impl/login_prefs";

type Mode = "login" | "register";

export const Login: React.FC = () => {
  const prefs = useMemo(() => getStoredPrefs(), []);
  const [mode, setMode] = useState<Mode>("login");
  const [username, setUsername] = useState(prefs.username);
  const [password, setPassword] = useState(prefs.password);
  const [registerUsername, setRegisterUsername] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberPassword, setRememberPassword] = useState(prefs.rememberPassword);
  const [autoLogin, setAutoLogin] = useState(prefs.autoLogin);
  const [loading, setLoading] = useState(false);
  const autoLoginTried = useRef(false);
  const { login, register } = useApp();

  const navigate = useNavigate();

  const canLogin = username.trim() !== "" && password !== "";
  const canRegister =
    registerUsername.trim() !== "" &&
    registerPassword !== "" &&
    registerPassword === confirmPassword;

  const handleLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canLogin || loading) return;
    setLoading(true);
    try {
      await login(username, password);
      persistLoginPrefs(username, password, rememberPassword, autoLogin);
      toast.success("登录成功，欢迎回来");
      navigate("/overview");
    } catch (err: any) {
      toast.error(err.message || "登录失败");
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canRegister || loading) return;
    setLoading(true);
    try {
      await register(registerUsername, registerPassword);
      persistLoginPrefs(registerUsername, registerPassword, rememberPassword, autoLogin);
      toast.success("注册成功，已登录");
      navigate("/overview");
    } catch (err: any) {
      toast.error(err.message || "注册失败");
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!prefs.autoLogin || autoLoginTried.current) return;
    autoLoginTried.current = true;
    void handleLogin();
  }, []);

  useEffect(() => {
    try {
      if (window.sessionStorage?.getItem("hx_session_expired")) {
        window.sessionStorage?.removeItem("hx_session_expired");
        toast.info("登录已过期，请重新登录");
      }
    } catch {}
  }, []);

  const linkClass = "cursor-pointer text-brand underline-offset-4 hover:underline";

  return (
    <div
      className="relative flex min-h-screen flex-col overflow-hidden bg-background bg-cover bg-center px-4 pt-10 pb-8"
      style={{ backgroundImage: `url(${slidingBack})` }}
    >
      <div className="relative mx-auto flex min-h-[600px] w-full max-w-[860px] flex-1 items-center justify-center">
        <AuthPanel active={mode === "login"}>
          <form onSubmit={handleLogin} className="flex w-full flex-col gap-5">
            <div>
              <div className="text-2xl font-light tracking-wide">
                欢迎<b className="font-semibold">回来</b>
              </div>
              <div className="text-sm text-muted-foreground">登录您的账户</div>
            </div>
            <Field label="用户名">
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoFocus
              />
            </Field>
            <Field label="密码">
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <CheckOption
                label="记住密码"
                checked={rememberPassword}
                onCheckedChange={(checked) => {
                  setRememberPassword(checked);
                  if (!checked) setAutoLogin(false);
                }}
              />
              <CheckOption
                label="自动登录"
                checked={autoLogin}
                onCheckedChange={(checked) => {
                  setAutoLogin(checked);
                  if (checked) setRememberPassword(true);
                }}
              />
            </div>
            <Button type="submit" className="w-full" disabled={!canLogin || loading}>
              {loading ? "处理中..." : "登录"}
            </Button>
            <div className="text-center text-sm text-muted-foreground">
              没有账号？{" "}
              <button type="button" onClick={() => setMode("register")} className={linkClass}>
                去注册
              </button>
            </div>
          </form>
        </AuthPanel>

        <AuthPanel active={mode === "register"}>
          <form onSubmit={handleRegister} className="flex w-full flex-col gap-5">
            <div>
              <div className="text-2xl font-light tracking-wide">开始</div>
              <div className="text-sm text-muted-foreground">创建您的账户</div>
            </div>
            <Field label="注册用户名">
              <Input
                value={registerUsername}
                onChange={(event) => setRegisterUsername(event.target.value)}
                autoComplete="username"
              />
            </Field>
            <Field label="注册密码">
              <Input
                type="password"
                value={registerPassword}
                onChange={(event) => setRegisterPassword(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Field
              label="确认密码"
              error={
                confirmPassword !== "" && registerPassword !== confirmPassword
                  ? "两次的密码不匹配"
                  : undefined
              }
            >
              <Input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />
            </Field>
            <Button type="submit" className="w-full" disabled={!canRegister || loading}>
              {loading ? "处理中..." : "注册"}
            </Button>
            <div className="text-center text-sm text-muted-foreground">
              已有账号？{" "}
              <button type="button" onClick={() => setMode("login")} className={linkClass}>
                去登录
              </button>
            </div>
          </form>
        </AuthPanel>

        <AuthPanelSlider onRight={mode === "login"}>
          <div
            className="flex size-full flex-col bg-card bg-cover p-9"
            style={{ backgroundImage: `url(${slidingForm})` }}
          >
            <div className="rounded-lg bg-card/85 p-4 text-card-foreground backdrop-blur-sm">
              <h1 aria-label="HX-Email" className="mb-4 text-[34px] font-light">
                HX<span className="font-bold text-brand">-Email</span>
              </h1>
              <p className="text-base leading-7">
                多邮箱统一管理平台，集中管理账号、临时邮箱、平台绑定与验证码读取流程。
              </p>
            </div>
          </div>
        </AuthPanelSlider>
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={() => setMode(mode === "login" ? "register" : "login")}
        className="mx-auto mt-6 bg-background/70 backdrop-blur-sm md:hidden"
      >
        {mode === "login" ? "新用户? 去注册" : "已拥有账号，去登录"}
      </Button>

      <footer className="mt-4 flex items-center justify-center">
        <nav
          aria-label="站点链接"
          className="flex items-center gap-4 rounded-full border bg-background/70 px-5 py-2 text-xs backdrop-blur-sm"
        >
          <a href="/home" className="transition-colors hover:text-brand">
            产品首页
          </a>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <a href="/privacy/zh" className="transition-colors hover:text-brand">
            隐私政策
          </a>
          <span aria-hidden="true" className="text-muted-foreground">
            ·
          </span>
          <a href="/terms/zh" className="transition-colors hover:text-brand">
            服务条款
          </a>
        </nav>
      </footer>
    </div>
  );
};
