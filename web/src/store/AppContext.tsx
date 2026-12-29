import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api } from "../api/client";
import type {
  EmailAccount,
  Group,
  GroupTokenStatus,
  Overview,
  Platform,
  Tag,
  UsableEmail,
  User,
} from "../types";
import type { ActionsValue, AuthValue, DataValue } from "./appContextTypes";
import {
  clearStoredToken,
  getStoredToken,
  getStoredUser,
  setStoredToken,
  setStoredUser,
  suppressStoredAutoLogin,
} from "./authStorage";
import {
  appendAlias,
  patchEmailGroups,
  toListAccount,
  upsertAccount,
  upsertEmails,
} from "./listPatches";

type AppContextValue = AuthValue & DataValue & ActionsValue;

const EMPTY_DATA: DataValue = {
  groups: [],
  tags: [],
  emails: [],
  platforms: [],
  accounts: [],
  overview: null,
  groupTokenStatus: null,
  loading: false,
};

/**
 * 三个 context 分开: 数据变化不重渲染只用登录态或动作的组件 (侧栏, 路由守卫)
 * .agents/notes/implemented/architecture/2026-12-29-web-app-context-split.md
 */
const AuthContext = createContext<AuthValue | null>(null);
const DataContext = createContext<DataValue | null>(null);
const ActionsContext = createContext<ActionsValue | null>(null);

/**
 * 每个列表一个序号: 后发起的请求和本地补丁作废更早的在途结果.
 * .agents/notes/implemented/architecture/2026-12-29-account-list-brief-view.md
 */
function useLatest(): { begin: () => number; isCurrent: (n: number) => boolean } {
  const seq = useRef(0);
  return useMemo(
    () => ({ begin: () => ++seq.current, isCurrent: (n: number) => n === seq.current }),
    [],
  );
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(getStoredUser);
  const [token, setToken] = useState<string | null>(getStoredToken);
  const [data, setData] = useState<DataValue>(EMPTY_DATA);
  const emailsSeq = useLatest();
  const accountsSeq = useLatest();

  const patch = useCallback((next: (d: DataValue) => Partial<DataValue>) => {
    setData((d) => ({ ...d, ...next(d) }));
  }, []);

  const refreshGroups = useCallback(async () => {
    const groups = await api.listGroups();
    patch(() => ({ groups }));
  }, [patch]);

  const refreshEmails = useCallback(async () => {
    const n = emailsSeq.begin();
    const emails = await api.listUsableEmails();
    if (emailsSeq.isCurrent(n)) patch(() => ({ emails }));
  }, [patch, emailsSeq]);

  const refreshPlatforms = useCallback(async () => {
    const platforms = await api.listPlatforms();
    patch(() => ({ platforms }));
  }, [patch]);

  const refreshAccounts = useCallback(async () => {
    const n = accountsSeq.begin();
    try {
      const accounts = await api.listEmailAccounts();
      if (accountsSeq.isCurrent(n)) patch(() => ({ accounts }));
    } catch {
      /* keep previous accounts on error */
    }
  }, [patch, accountsSeq]);

  const refreshOverview = useCallback(async () => {
    try {
      const overview = await api.overview();
      patch(() => ({ overview }));
    } catch {
      /* keep previous overview on error */
    }
  }, [patch]);

  const refreshGroupTokenStatus = useCallback(async () => {
    try {
      const status = await api.getGroupTokenStatus();
      setData((d) =>
        d.groupTokenStatus && JSON.stringify(d.groupTokenStatus) === JSON.stringify(status)
          ? d
          : { ...d, groupTokenStatus: status },
      );
    } catch {
      /* keep previous index on error */
    }
  }, []);

  const refreshTags = useCallback(async () => {
    const tags = await api.listTags();
    patch(() => ({ tags }));
  }, [patch]);

  // overview 由工作台页自己挂载时拉, 启动不再重复
  const refreshAll = useCallback(async () => {
    await Promise.allSettled([
      refreshGroups(),
      refreshEmails(),
      refreshPlatforms(),
      refreshAccounts(),
      refreshGroupTokenStatus(),
      refreshTags(),
    ]);
  }, [
    refreshGroups,
    refreshEmails,
    refreshPlatforms,
    refreshAccounts,
    refreshGroupTokenStatus,
    refreshTags,
  ]);

  const mergeEmails = useCallback(
    (incoming: UsableEmail[]) => {
      emailsSeq.begin();
      patch((d) => ({ emails: upsertEmails(d.emails, incoming) }));
    },
    [patch, emailsSeq],
  );

  const signIn = useCallback((accessToken: string, nextUser: User) => {
    setStoredToken(accessToken);
    setStoredUser(nextUser);
    setUser(nextUser);
    setToken(accessToken);
  }, []);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await api.login(username, password);
      signIn(res.access_token, res.user);
    },
    [signIn],
  );

  const register = useCallback(
    async (username: string, password: string) => {
      const res = await api.register(username, password);
      signIn(res.access_token, res.user);
    },
    [signIn],
  );

  const updateCredentials = useCallback(async (username: string, password: string) => {
    const res = await api.updateCredentials(username, password);
    setStoredUser(res.user);
    setUser(res.user);
    return res.user;
  }, []);

  const signOut = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
    setData(EMPTY_DATA);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {}
    suppressStoredAutoLogin();
    signOut();
  }, [signOut]);

  const createGroup = useCallback(
    async (...args: Parameters<ActionsValue["createGroup"]>) => {
      const g = await api.createGroup(...args);
      await Promise.all([refreshGroups(), refreshGroupTokenStatus()]);
      return g;
    },
    [refreshGroups, refreshGroupTokenStatus],
  );

  const updateGroup = useCallback(
    async (...args: Parameters<ActionsValue["updateGroup"]>) => {
      const g = await api.updateGroup(...args);
      patch((d) => ({ emails: patchEmailGroups(d.emails, g) }));
      await Promise.all([refreshGroups(), refreshGroupTokenStatus()]);
      return g;
    },
    [patch, refreshGroups, refreshGroupTokenStatus],
  );

  // 删分组对邮件和账号的影响取决于库外键, 仍整表重拉
  const deleteGroups = useCallback(
    async (ids: number[]) => {
      if (ids.length === 1) await api.deleteGroup(ids[0]);
      else await api.deleteGroups(ids);
      await Promise.all([refreshGroups(), refreshEmails(), refreshGroupTokenStatus()]);
    },
    [refreshGroups, refreshEmails, refreshGroupTokenStatus],
  );

  const deleteGroup = useCallback((id: number) => deleteGroups([id]), [deleteGroups]);

  const reorderGroups = useCallback(
    async (orderedIds: number[]) => {
      await api.reorderGroups(orderedIds);
      await refreshGroups();
    },
    [refreshGroups],
  );

  const createEmail = useCallback(
    async (address: string, label = "", groupId?: number | null) => {
      const e = await api.createUsableEmail(address, label);
      const organized = groupId ? await api.organizeUsableEmail(e.id, { group_id: groupId }) : e;
      // 详情带服务端按地址解析出的 email_account_id, 比整表重拉小得多
      const detail = await api.getUsableEmail(e.id).catch(() => e);
      mergeEmails([{ ...e, ...organized, ...detail }]);
      void refreshGroupTokenStatus();
      return e;
    },
    [mergeEmails, refreshGroupTokenStatus],
  );

  const organizeEmail = useCallback(
    async (id: number, update: Parameters<ActionsValue["organizeEmail"]>[1]) => {
      const e = await api.organizeUsableEmail(id, update);
      mergeEmails([e]);
      void refreshGroupTokenStatus();
      return e;
    },
    [mergeEmails, refreshGroupTokenStatus],
  );

  const createPlatform = useCallback(
    async (name: string) => {
      const p = await api.createPlatform(name);
      await refreshPlatforms();
      return p;
    },
    [refreshPlatforms],
  );

  const updatePlatform = useCallback(
    async (id: number, name: string) => {
      const p = await api.updatePlatform(id, name);
      await refreshPlatforms();
      return p;
    },
    [refreshPlatforms],
  );

  const deletePlatform = useCallback(
    async (id: number) => {
      await api.deletePlatform(id);
      await refreshPlatforms();
    },
    [refreshPlatforms],
  );

  const createAccount = useCallback(
    async (input: Parameters<ActionsValue["createAccount"]>[0]) => {
      const a = await api.createEmailAccount(input);
      const listed = toListAccount(a);
      accountsSeq.begin();
      patch((d) => ({ accounts: upsertAccount(d.accounts, listed) }));
      mergeEmails(listed.usable_emails);
      void refreshGroupTokenStatus();
      return a;
    },
    [patch, accountsSeq, mergeEmails, refreshGroupTokenStatus],
  );

  const addAlias = useCallback(
    async (accountId: number, address: string, label?: string) => {
      const alias = await api.addAlias(accountId, address, label);
      const linked: UsableEmail = { ...alias, email_account_id: accountId };
      accountsSeq.begin();
      patch((d) => ({ accounts: appendAlias(d.accounts, accountId, linked) }));
      mergeEmails([linked]);
      void refreshGroupTokenStatus();
      return alias;
    },
    [patch, accountsSeq, mergeEmails, refreshGroupTokenStatus],
  );

  const createTempMail = useCallback(
    async (label: string) => {
      const e = await api.createTempMail(label);
      mergeEmails([e]);
      return e;
    },
    [mergeEmails],
  );

  useEffect(() => {
    if (token) void refreshAll();
  }, [token, refreshAll]);

  // 有 token 没本地用户时问后端, 不再猜成管理员
  useEffect(() => {
    if (!token || user) return;
    let cancelled = false;
    api
      .getMe()
      .then((me) => {
        if (cancelled) return;
        setStoredUser(me);
        setUser(me);
      })
      .catch(() => {
        /* 401 走 session-expired 登出 */
      });
    return () => {
      cancelled = true;
    };
  }, [token, user]);

  useEffect(() => {
    window.addEventListener("auth:session-expired", signOut);
    return () => window.removeEventListener("auth:session-expired", signOut);
  }, [signOut]);

  const auth = useMemo<AuthValue>(
    () => ({ user, token, login, logout, register, updateCredentials }),
    [user, token, login, logout, register, updateCredentials],
  );

  const actions = useMemo<ActionsValue>(
    () => ({
      refreshAll,
      refreshGroups,
      refreshEmails,
      refreshPlatforms,
      refreshAccounts,
      refreshOverview,
      refreshGroupTokenStatus,
      createGroup,
      updateGroup,
      deleteGroup,
      deleteGroups,
      reorderGroups,
      createEmail,
      organizeEmail,
      createPlatform,
      updatePlatform,
      deletePlatform,
      createAccount,
      addAlias,
      createTempMail,
    }),
    [
      refreshAll,
      refreshGroups,
      refreshEmails,
      refreshPlatforms,
      refreshAccounts,
      refreshOverview,
      refreshGroupTokenStatus,
      createGroup,
      updateGroup,
      deleteGroup,
      deleteGroups,
      reorderGroups,
      createEmail,
      organizeEmail,
      createPlatform,
      updatePlatform,
      deletePlatform,
      createAccount,
      addAlias,
      createTempMail,
    ],
  );

  return (
    <AuthContext.Provider value={auth}>
      <ActionsContext.Provider value={actions}>
        <DataContext.Provider value={data}>{children}</DataContext.Provider>
      </ActionsContext.Provider>
    </AuthContext.Provider>
  );
};

function useRequired<T>(context: React.Context<T | null>): T {
  const value = useContext(context);
  if (!value) throw new Error("useApp must be used within AppProvider");
  return value;
}

/** 只要登录态的组件用它, 列表刷新不会重渲染. */
export const useAuth = (): AuthValue => useRequired(AuthContext);
const useAppActions = (): ActionsValue => useRequired(ActionsContext);
const useAppData = (): DataValue => useRequired(DataContext);

/** 全量视图, 兼容旧页面; 订阅全部三个 context. */
export const useApp = (): AppContextValue => {
  const auth = useAuth();
  const data = useAppData();
  const actions = useAppActions();
  return useMemo(() => ({ ...auth, ...data, ...actions }), [auth, data, actions]);
};
