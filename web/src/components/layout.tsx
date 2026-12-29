import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@hx/ui/ui/sidebar";
import { ThemeToggle } from "@hx/ui/ui/theme-toggle";
import { AnimatePresence, motion } from "framer-motion";
import type React from "react";
import { Suspense } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import logoPng from "../assets/logo-72.png";
import logoWebp from "../assets/logo-72.webp";
import { useAuth } from "../store/AppContext";
import {
  IconActivity,
  IconBell,
  IconClock,
  IconCode,
  IconDatabase,
  IconGithub,
  IconInbox,
  IconKey,
  IconLogout,
  IconMail,
  IconServer,
  IconSettings,
  IconShield,
} from "./icons";

const NAV = [
  { to: "/overview", label: "工作台", icon: IconInbox },
  { to: "/accounts", label: "可用邮箱", icon: IconMail },
  { to: "/send-mail", label: "发送邮件", icon: IconMail },
  { to: "/platforms", label: "平台绑定", icon: IconServer },
  { to: "/temp-mail", label: "临时邮箱", icon: IconClock },
  { to: "/messaging", label: "消息插件", icon: IconBell },
  { to: "/subscriptions", label: "消息订阅", icon: IconActivity },
  { to: "/token-tool", label: "OAuth Token", icon: IconKey },
  { to: "/refresh-log", label: "刷新日志", icon: IconClock },
  { to: "/pool-admin", label: "邮箱池", icon: IconDatabase },
  { to: "/audit", label: "审计日志", icon: IconShield },
  { to: "/api", label: "API 接入", icon: IconCode },
  { to: "/settings", label: "设置", icon: IconSettings },
];

const isActivePath = (pathname: string, to: string): boolean =>
  pathname === to || pathname.startsWith(`${to}/`);

// 窄屏只留图标, 不收成抽屉: 退出登录要一直可点
export const AppSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const handleLogout = async (): Promise<void> => {
    await logout();
    toast.success("已退出登录");
    navigate("/login");
  };

  return (
    <Sidebar collapsible="none" className="h-svh w-16 shrink-0 border-r md:w-40">
      <SidebarHeader className="h-14 flex-row items-center justify-center gap-3 border-b px-3 md:justify-start md:px-4">
        {/* 36px 位 2x 图, 免拉 512 图标 */}
        <picture className="flex shrink-0">
          <source srcSet={logoWebp} type="image/webp" />
          <img
            src={logoPng}
            alt="HX-Email"
            width="36"
            height="36"
            draggable={false}
            className="size-9 rounded-lg object-contain"
          />
        </picture>
        <div className="hidden flex-col leading-tight md:flex">
          <span className="gradient-text text-sm font-semibold">HX-Email</span>
          <span className="text-[10px] text-muted-foreground">可用邮箱工作台</span>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="px-2 md:px-3">
          <SidebarMenu>
            {NAV.map((item) => (
              <SidebarMenuItem key={item.to}>
                <SidebarMenuButton
                  asChild
                  isActive={isActivePath(pathname, item.to)}
                  className="justify-center md:justify-start"
                >
                  <NavLink to={item.to} aria-label={item.label} title={item.label}>
                    <item.icon size={16} />
                    <span className="hidden md:inline">{item.label}</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t px-2 md:px-3">
        {user && (
          <div className="hidden min-w-0 flex-col rounded-md bg-sidebar-accent px-3 py-2 md:flex">
            <span className="truncate text-xs font-medium">{user.username}</span>
            <span className="text-[10px] text-muted-foreground">
              {user.is_admin ? "管理员" : "普通用户"}
            </span>
          </div>
        )}
        <div className="flex justify-center md:justify-start md:px-1">
          <ThemeToggle size={18} aria-label="切换亮暗主题" />
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => void handleLogout()}
              aria-label="退出登录"
              title="退出登录"
              className="justify-center hover:bg-destructive/10 hover:text-destructive md:justify-start"
            >
              <IconLogout size={16} />
              <span className="hidden md:inline">退出登录</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="justify-center md:justify-start">
              <a
                href="https://github.com/HengXin666/HX-Email"
                target="_blank"
                rel="noreferrer"
                aria-label="GitHub"
                title="GitHub"
              >
                <IconGithub size={16} />
                <span className="hidden md:inline">GitHub</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
};

// 已登录壳; 页面懒加载时侧栏常驻, 只主区占位
export const ProtectedLayout: React.FC<{
  children: React.ReactNode;
  fallback: React.ReactNode;
}> = ({ children, fallback }) => {
  const location = useLocation();
  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <AppSidebar />
      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="flex-1 flex flex-col min-w-0 overflow-hidden"
        >
          <Suspense fallback={fallback}>{children}</Suspense>
        </motion.main>
      </AnimatePresence>
    </SidebarProvider>
  );
};

// HX-UI 暂无页头组件, 保留最小实现
export const Topbar: React.FC<{ title: string; subtitle?: string; actions?: React.ReactNode }> = ({
  title,
  subtitle,
  actions,
}) => (
  <div className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 border-b bg-background/60 px-3 py-2 backdrop-blur-xl sm:px-6">
    <div className="min-w-0">
      <h1 className="text-base font-semibold">{title}</h1>
      {subtitle && (
        <div className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</div>
      )}
    </div>
    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
  </div>
);
