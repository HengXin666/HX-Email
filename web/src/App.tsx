import { Skeleton } from "@hx/ui/ui/skeleton";
import type React from "react";
import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useBrowserNotifications } from "./hooks/useBrowserNotifications";
import { Login } from "./pages/Login";
import { useAuth } from "./store/AppContext";

type PageLoader = () => Promise<{ default: React.ComponentType }>;

const loadLayout = () => import("./components/layout");
const ProtectedLayout = lazy(() => loadLayout().then((m) => ({ default: m.ProtectedLayout })));
const Home = lazy(() => import("./pages/Home").then((m) => ({ default: m.Home })));
const Privacy = lazy(() => import("./pages/Privacy").then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import("./pages/Terms").then((m) => ({ default: m.Terms })));

// 路由按需加载; Login 是未登录首屏, 保持同步免一次瀑布
const PROTECTED: ReadonlyArray<readonly [string, PageLoader]> = [
  ["/overview", () => import("./pages/Overview").then((m) => ({ default: m.Overview }))],
  ["/accounts", () => import("./pages/Accounts").then((m) => ({ default: m.Accounts }))],
  ["/send-mail", () => import("./pages/SendMail").then((m) => ({ default: m.SendMail }))],
  ["/platforms", () => import("./pages/Platforms").then((m) => ({ default: m.Platforms }))],
  ["/temp-mail", () => import("./pages/TempMail").then((m) => ({ default: m.TempMail }))],
  ["/token-tool", () => import("./pages/TokenTool").then((m) => ({ default: m.TokenTool }))],
  ["/messaging", () => import("./pages/Messaging").then((m) => ({ default: m.Messaging }))],
  [
    "/subscriptions",
    () => import("./pages/Subscriptions").then((m) => ({ default: m.Subscriptions })),
  ],
  ["/api", () => import("./pages/ApiAccess").then((m) => ({ default: m.ApiAccess }))],
  ["/settings", () => import("./pages/Settings").then((m) => ({ default: m.Settings }))],
  ["/refresh-log", () => import("./pages/RefreshLog").then((m) => ({ default: m.RefreshLogPage }))],
  ["/pool-admin", () => import("./pages/PoolAdmin").then((m) => ({ default: m.PoolAdmin }))],
  ["/audit", () => import("./pages/AuditLog").then((m) => ({ default: m.AuditLog }))],
];

const PROTECTED_PAGES = PROTECTED.map(([path, load]) => ({ path, load, Page: lazy(load) }));

const BRAND_ALIASES = {
  home: ["/home", "/home/", "/home.html"],
  privacy: ["/privacy", "/privacy/", "/privacy-policy", "/privacy.html"],
  terms: ["/terms", "/terms/", "/terms-of-service", "/terms.html"],
};

const PageFallback: React.FC = () => (
  <div aria-busy="true" className="flex h-svh w-full flex-col gap-3 p-6">
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-4 w-full max-w-xl" />
    <Skeleton className="h-4 w-full max-w-md" />
  </div>
);

/**
 * 壳与页并行拉, 免瀑布
 * .agents/notes/implemented/architecture/2026-12-29-web-route-splitting.md
 */
const RequireAuth: React.FC<{ load: PageLoader; children: React.ReactNode }> = ({
  load,
  children,
}) => {
  const { token } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  void loadLayout();
  void load();
  return <ProtectedLayout fallback={<PageFallback />}>{children}</ProtectedLayout>;
};

const App: React.FC = () => {
  const { token, user } = useAuth();
  useBrowserNotifications(!!token, user?.id);

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={token ? <Navigate to="/overview" replace /> : <Login />} />
        {BRAND_ALIASES.home.map((p) => (
          <Route key={p} path={p} element={<Home />} />
        ))}
        {BRAND_ALIASES.privacy.map((p) => (
          <Route key={p} path={p} element={<Privacy lang="en" />} />
        ))}
        <Route path="/privacy/zh" element={<Privacy lang="zh" />} />
        {BRAND_ALIASES.terms.map((p) => (
          <Route key={p} path={p} element={<Terms lang="en" />} />
        ))}
        <Route path="/terms/zh" element={<Terms lang="zh" />} />
        {PROTECTED_PAGES.map(({ path, load, Page }) => (
          <Route
            key={path}
            path={path}
            element={
              <RequireAuth load={load}>
                <Page />
              </RequireAuth>
            }
          />
        ))}
        <Route path="*" element={<Navigate to={token ? "/overview" : "/home"} replace />} />
      </Routes>
    </Suspense>
  );
};

export default App;
