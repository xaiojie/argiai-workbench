/**
 * 跨域名三端生态导航与一次性免登票据（SSO）桥接器
 *
 * 生效规则：
 * - 仅在三域名生产集群（argiai.com / argiagent.com / ailanyun.com）自动将跨端链接映射到对应主域名并携带一次性 60s sso_ticket；
 * - 在测试服（argi.papaclaoud.top）、IP（119.29.206.75）或本地开发（localhost）下保持同域路径不变，零副作用。
 */

const TOKEN_KEY = 'argiai_auth_token';
const LEGACY_TOKEN_KEY = 'argiai_token';
const ME_CACHE_KEY = 'argiai_me_cache_v1';

const ECOSYSTEM_HOSTS = new Set([
  'argiai.com',
  'www.argiai.com',
  'argiagent.com',
  'www.argiagent.com',
  'ailanyun.com',
  'www.ailanyun.com',
]);

export type PortalKind = 'community' | 'workbench' | 'im' | 'lanyun';

export function isThreeDomainCluster(): boolean {
  try {
    return ECOSYSTEM_HOSTS.has(window.location.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function readLocalToken(): string {
  try {
    return (
      localStorage.getItem(TOKEN_KEY) ||
      sessionStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem(LEGACY_TOKEN_KEY) ||
      sessionStorage.getItem(LEGACY_TOKEN_KEY) ||
      ''
    ).trim();
  } catch {
    return '';
  }
}

function saveExchangedSession(data: any): void {
  if (!data?.token) return;
  const tok = String(data.token);
  try {
    localStorage.setItem(TOKEN_KEY, tok);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    const meObj = { ...data, authenticated: true };
    delete meObj.token;
    localStorage.setItem(ME_CACHE_KEY, JSON.stringify({ tokTail: tok.slice(-16), me: meObj }));
  } catch {
    // ignore storage errors
  }
}

/**
 * 启动阶段消费 URL 中的 ?sso_ticket=...（用后即焚并立即清理地址栏）。
 * 无票据时 0ms 直接返回，不发任何网络请求。
 */
export async function consumeSsoTicketFromUrl(): Promise<void> {
  try {
    const url = new URL(window.location.href);
    const ticket = (url.searchParams.get('sso_ticket') || '').trim();
    if (!ticket) return;

    url.searchParams.delete('sso_ticket');
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState({}, '', cleanUrl || '/');

    const resp = await fetch('/api/auth/sso-exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
    });
    if (!resp.ok) return;
    const data = await resp.json().catch(() => null);
    if (data?.token) {
      saveExchangedSession(data);
    }
  } catch {
    // ignore transient network errors
  }
}

function resolveEcosystemTargetUrl(rawHref: string, currentPortal: PortalKind): URL | null {
  if (!isThreeDomainCluster()) return null;
  if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(rawHref, window.location.href);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!ECOSYSTEM_HOSTS.has(host)) return null;

  const p = parsed.pathname || '/';
  // 绝不拦截后台路径
  if (p === '/admin' || p.startsWith('/admin/')) return null;

  const isSameHost = host === window.location.hostname.toLowerCase();
  let targetOrigin = `${parsed.protocol}//${host}`;
  let targetPath = p;

  if (isSameHost) {
    if (p === '/workbench' || p.startsWith('/workbench/')) {
      targetOrigin = 'https://argiagent.com';
    } else if (p === '/im' || p.startsWith('/im/')) {
      targetOrigin = 'https://argiai.com';
    } else if (p === '/lanyun' || p.startsWith('/lanyun/')) {
      targetOrigin = 'https://ailanyun.com';
      targetPath = p.replace(/^\/lanyun\/?/, '/');
    } else if (p === '/' && (currentPortal === 'workbench' || currentPortal === 'lanyun')) {
      targetOrigin = 'https://argiai.com';
    } else {
      return null;
    }
  }

  const out = new URL(`${targetPath}${parsed.search}${parsed.hash}`, targetOrigin);
  if (out.hostname.toLowerCase() === window.location.hostname.toLowerCase()) {
    return null;
  }
  return out;
}

async function navigateWithSso(targetUrl: URL, openInNewTab: boolean): Promise<void> {
  const tok = readLocalToken();
  const popup = openInNewTab && tok ? window.open('about:blank', '_blank') : null;
  let finalUrl = targetUrl.toString();
  if (tok) {
    try {
      const resp = await fetch('/api/auth/sso-ticket', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tok}`,
        },
        body: JSON.stringify({ target_host: targetUrl.hostname }),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data?.ticket) {
          const u = new URL(targetUrl.toString());
          u.searchParams.set('sso_ticket', String(data.ticket));
          finalUrl = u.toString();
        }
      }
    } catch {
      // fallback to plain navigation
    }
  }
  if (openInNewTab) {
    if (popup && !popup.closed) {
      popup.location.href = finalUrl;
    } else {
      window.open(finalUrl, '_blank', 'noopener,noreferrer');
    }
  } else {
    window.location.href = finalUrl;
  }
}

export function navigateToPortalPath(href: string, currentPortal: PortalKind = 'community', openInNewTab = false): void {
  const targetUrl = resolveEcosystemTargetUrl(href, currentPortal);
  if (targetUrl) {
    void navigateWithSso(targetUrl, openInNewTab);
    return;
  }
  if (openInNewTab) {
    window.open(href, '_blank', 'noopener,noreferrer');
  } else {
    window.location.href = href;
  }
}

let bridgeInstalled = false;

/**
 * 安装全局跨域名生态链接拦截器：
 * 仅在 argiai.com / argiagent.com / ailanyun.com 三域名环境下生效，
 * 自动把跨端入口跳转到对应独立域名并携带一次性免登票据。
 */
export function installCrossDomainLinkBridge(currentPortal: PortalKind): void {
  if (bridgeInstalled || typeof document === 'undefined') return;
  bridgeInstalled = true;

  document.addEventListener(
    'click',
    (ev) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) {
        return;
      }
      const el = ev.target instanceof Element ? ev.target.closest('a[href]') : null;
      if (!el) return;
      const href = el.getAttribute('href') || '';
      const targetUrl = resolveEcosystemTargetUrl(href, currentPortal);
      if (!targetUrl) return;

      ev.preventDefault();
      ev.stopPropagation();
      const openBlank = (el.getAttribute('target') || '').toLowerCase() === '_blank';
      void navigateWithSso(targetUrl, openBlank);
    },
    true,
  );
}
