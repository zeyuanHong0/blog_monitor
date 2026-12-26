import { MonitorContext } from "./types";

/**
 * 生成唯一的会话ID
 * @returns 会话ID字符串
 */
export const generateSessionId = (): string => {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `${timestamp}-${random}`;
};

export const generateVisitId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
    return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === "x" ? value : (value & 3) | 8).toString(16);
  });
};

export const getMonitorSessionId = (): string => {
  const key = "web-observer-session";
  const lifetime = 30 * 60 * 1000;
  const now = Date.now();
  try {
    const stored = JSON.parse(sessionStorage.getItem(key) || "null") as {
      id: string;
      lastSeen: number;
    } | null;
    const id =
      stored &&
      typeof stored.id === "string" &&
      now - stored.lastSeen < lifetime
        ? stored.id
        : generateSessionId();
    sessionStorage.setItem(key, JSON.stringify({ id, lastSeen: now }));
    return id;
  } catch {
    return generateSessionId();
  }
};

export const refreshMonitorSession = (id: string): string => {
  try {
    const stored = JSON.parse(
      sessionStorage.getItem("web-observer-session") || "null",
    ) as { id: string; lastSeen: number } | null;
    const now = Date.now();
    const next =
      stored &&
      typeof stored.id === "string" &&
      now - stored.lastSeen < 30 * 60 * 1000
        ? stored.id
        : generateSessionId();
    sessionStorage.setItem(
      "web-observer-session",
      JSON.stringify({ id: next, lastSeen: now }),
    );
    return next;
  } catch {
    return id;
  }
};

/**
 * 返回当前页面的URL和标题
 * @returns 包含URL和标题的对象
 */
export const getPageInfo = () => {
  return {
    url: window.location.href,
    title: document.title,
  };
};

/**
 * 返回浏览器/设备基本信息字符串
 * @returns 包含浏览器、操作系统和设备类型的字符串
 */
export const parseUserAgent = (): string => {
  const ua = navigator.userAgent;

  let browser = "Unknown Browser";
  if (/Firefox\/(\S+)/.test(ua)) {
    browser = `Firefox ${RegExp.$1}`;
  } else if (/Edg\/(\S+)/.test(ua)) {
    browser = `Edge ${RegExp.$1}`;
  } else if (/Chrome\/(\S+)/.test(ua)) {
    browser = `Chrome ${RegExp.$1}`;
  } else if (/Safari\/(\S+)/.test(ua) && /Version\/(\S+)/.test(ua)) {
    browser = `Safari ${RegExp.$1}`;
  }

  let device = "Desktop";
  if (/Mobi|Android|iPhone|iPad/i.test(ua)) {
    device = /iPad/i.test(ua) ? "Tablet" : "Mobile";
  }

  let os = "Unknown OS";
  if (/Windows NT ([\d.]+)/.test(ua)) {
    os = `Windows ${RegExp.$1}`;
  } else if (/Mac OS X ([\d_]+)/.test(ua)) {
    os = `macOS ${RegExp.$1.replace(/_/g, ".")}`;
  } else if (/Android ([\d.]+)/.test(ua)) {
    os = `Android ${RegExp.$1}`;
  } else if (/iPhone OS ([\d_]+)/.test(ua)) {
    os = `iOS ${RegExp.$1.replace(/_/g, ".")}`;
  } else if (/Linux/.test(ua)) {
    os = "Linux";
  }

  return `${browser} | ${os} | ${device}`;
};

/**
 *
 * @param ctx
 * @returns 基础上报结构
 */
export const createBasedata = (ctx: MonitorContext) => {
  return {
    appId: ctx.config.appId,
    sessionId: ctx.sessionId,
    url: getPageInfo().url,
    userAgent: parseUserAgent(),
    timestamp: Date.now(),
  };
};

/**
 * 检查 PerformanceObserver 是否支持指定的 entry type
 * @param entryType
 * @returns 是否支持指定的 entry type
 */
export const isEntryTypeSupported = (entryType: string): boolean => {
  if (typeof PerformanceObserver === "undefined") return false;
  return PerformanceObserver.supportedEntryTypes?.includes(entryType) ?? false;
};
