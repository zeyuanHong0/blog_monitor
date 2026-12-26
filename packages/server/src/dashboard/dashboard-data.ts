import type { MonitorError } from '@/collect/entities/error.entity';

export type Scope = 'front' | 'admin' | 'all';

export const ADMIN_PATH = '^/(admin|auth|github-callback|no-permission)(/|$)';
export const ADMIN_URL = `(^|://[^/]+/)(admin|auth|github-callback|no-permission)(/|[?&#]|$)`;

export function isAdminUrl(url: string): boolean {
  try {
    return new RegExp(ADMIN_PATH).test(
      new URL(url, 'http://localhost').pathname,
    );
  } catch {
    return false;
  }
}

export function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url.split('?')[0];
  }
}

export function externalReferrer(
  referrer: string | undefined,
  url: string,
): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).origin === new URL(url).origin ? null : referrer;
  } catch {
    return null;
  }
}

export function getErrorStatus(
  error: Pick<MonitorError, 'message' | 'resourceUrl'>,
): number | null {
  const match = error.message.match(
    /(?:status(?: code)?|状态码)\s*[:：]?\s*(\d{3})\b/i,
  );
  return match ? Number(match[1]) : null;
}

export function isExpectedError(
  error: Pick<MonitorError, 'message' | 'resourceUrl' | 'errorType'>,
): boolean {
  const status = getErrorStatus(error);
  if (status === 401) {
    if (!error.resourceUrl) return true;
    const path = normalizeUrl(error.resourceUrl);
    return !/\/(?:front\/|comments?\/)/i.test(path);
  }
  return status === 403 || status === 404;
}

export function errorGroupKey(error: MonitorError): string {
  if (error.errorType === 'resource')
    return `${error.errorType}:${normalizeUrl(error.resourceUrl || '')}:${error.message}`;
  if (error.errorType === 'ajax' || error.errorType === 'network') {
    return `${error.errorType}:${normalizeUrl(error.resourceUrl || '')}:${error.message.replace(/\?.*?(?=\s状态码|$)/, '')}`;
  }
  return `${error.errorType}:${error.message}`;
}

export function getDateKeys(start: string, end: string): string[] {
  const keys: string[] = [];
  const date = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  while (date <= last && !Number.isNaN(date.getTime())) {
    keys.push(date.toISOString().slice(0, 10));
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return keys;
}
