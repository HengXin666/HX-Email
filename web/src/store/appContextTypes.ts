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

export interface AuthValue {
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  updateCredentials: (username: string, password: string) => Promise<User>;
}

export interface DataValue {
  groups: Group[];
  tags: Tag[];
  emails: UsableEmail[];
  platforms: Platform[];
  accounts: EmailAccount[];
  overview: Overview | null;
  groupTokenStatus: GroupTokenStatus | null;
  loading: boolean;
}

export interface ActionsValue {
  refreshAll: () => Promise<void>;
  refreshGroups: () => Promise<void>;
  refreshEmails: () => Promise<void>;
  refreshPlatforms: () => Promise<void>;
  refreshAccounts: () => Promise<void>;
  refreshOverview: () => Promise<void>;
  refreshGroupTokenStatus: () => Promise<void>;
  createGroup: (
    name: string,
    color?: string,
    proxy_url?: string,
    notify_enabled?: boolean,
    polling_enabled?: boolean,
    allowed_provider?: string,
  ) => Promise<Group>;
  updateGroup: (
    id: number,
    name: string,
    color: string,
    proxy_url?: string,
    notify_enabled?: boolean,
    polling_enabled?: boolean,
    allowed_provider?: string,
  ) => Promise<Group>;
  deleteGroup: (id: number) => Promise<void>;
  deleteGroups: (ids: number[]) => Promise<void>;
  reorderGroups: (orderedIds: number[]) => Promise<void>;
  createEmail: (address: string, label?: string, groupId?: number | null) => Promise<UsableEmail>;
  organizeEmail: (
    id: number,
    data: { label?: string; group_id?: number | null; tag_ids?: number[] },
  ) => Promise<UsableEmail>;
  createPlatform: (name: string) => Promise<Platform>;
  updatePlatform: (id: number, name: string) => Promise<Platform>;
  deletePlatform: (id: number) => Promise<void>;
  createAccount: (data: {
    provider: string;
    primary_address: string;
    display_name: string;
    alias_addresses?: string[];
  }) => Promise<EmailAccount>;
  addAlias: (accountId: number, address: string, label?: string) => Promise<UsableEmail>;
  createTempMail: (label: string) => Promise<UsableEmail>;
}
