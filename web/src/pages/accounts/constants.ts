// 分组色板是存进数据库的分组颜色 (数据, 非主题样式), 旧分组与后端默认值同为 hex
export const GROUP_COLORS: readonly string[] = [
  "#58a6ff",
  "#3fb950",
  "#a371f7",
  "#f0883e",
  "#f85149",
  "#d29922",
  "#db61a2",
  "#6e7681",
];

export const PROVIDER_CHANNEL_OPTIONS = [
  { value: "", label: "不限渠道" },
  { value: "gmail", label: "Google Gmail" },
  { value: "outlook", label: "Microsoft Outlook" },
  { value: "qq", label: "QQ 邮箱" },
  { value: "163", label: "163 邮箱" },
  { value: "126", label: "126 邮箱" },
  { value: "aliyun", label: "阿里邮箱" },
  { value: "yahoo", label: "Yahoo" },
  { value: "custom", label: "自定义 IMAP" },
  { value: "temp_mail", label: "临时邮箱" },
];

export const IMPORT_PROVIDER_OPTIONS = [
  { value: "outlook", label: "Microsoft Outlook" },
  { value: "gmail", label: "Google Gmail" },
  { value: "auto", label: "自动识别" },
  { value: "yahoo", label: "Yahoo" },
  { value: "qq", label: "QQ 邮箱" },
  { value: "163", label: "163 邮箱" },
  { value: "126", label: "126 邮箱" },
  { value: "aliyun", label: "阿里邮箱" },
  { value: "custom", label: "自定义 IMAP" },
];

export const SORT_OPTIONS = [
  { value: "desc", label: "最新添加" },
  { value: "asc", label: "最早添加" },
];

export const OUTLOOK_ALIAS_MANAGE_URL = "https://account.live.com/names/manage";
export const UNGROUPED_GROUP_ID = 0;
export const EMAIL_PAGE_SIZE = 100;
export const MESSAGE_PAGE_SIZE = 30;
// 选中邮箱时, 缓存比这更旧才自动 IMAP 拉取
export const AUTO_FETCH_STALE_MS: number = 5 * 60 * 1000;
export const COPY_FAILED = "复制失败，请手动复制";
