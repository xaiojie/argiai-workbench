import { readUiLang } from './i18n';

const TOKEN_KEY = 'argiai_auth_token';
const LEGACY_TOKEN_KEY = 'argiai_token';
const LAST_ACCOUNT_KEY = 'argiai_last_account';

let unauthorizedListener: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null): void {
  unauthorizedListener = fn;
}

export function getToken(): string {
  try {
    return (
      localStorage.getItem(TOKEN_KEY) ||
      sessionStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem(LEGACY_TOKEN_KEY) ||
      sessionStorage.getItem(LEGACY_TOKEN_KEY) ||
      ''
    );
  } catch {
    return '';
  }
}

export function setToken(token: string, remember = true): void {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    sessionStorage.removeItem(LEGACY_TOKEN_KEY);
    if (token) (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    // ignore
  }
}

export function getSavedAccount(): string {
  try {
    const saved = (localStorage.getItem(LAST_ACCOUNT_KEY) || '').trim();
    return saved === 'owner' ? '' : saved;
  } catch {
    return '';
  }
}

export function setSavedAccount(account: string): void {
  try {
    if (account) localStorage.setItem(LAST_ACCOUNT_KEY, account);
    else localStorage.removeItem(LAST_ACCOUNT_KEY);
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers || {});
  headers.set('X-Argi-Lang', readUiLang());
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const resp = await fetch(path, { ...init, headers });
  const text = await resp.text();
  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!resp.ok) {
    const pub = ['/api/auth/login', '/api/auth/me', '/api/auth/public-config', '/api/auth/register', '/api/auth/sms/send', '/api/auth/login-phone'];
    if (resp.status === 401 && !pub.includes(path)) {
      setToken('');
      unauthorizedListener?.();
    }
    throw new ApiError(data?.message || `请求失败 (${resp.status})`, resp.status, data?.code || 'HTTP_ERROR');
  }
  return data as T;
}

export interface AuthMe {
  authenticated: boolean;
  user_id: string;
  subject: string;
  tenant_id: string;
  tenant_name: string;
  role_id: string;
  role_name: string;
  display_name: string;
  avatar_color: string;
  avatar_url?: string;
  role_title: string;
  argi_id: string;
  department?: string;
  job_title?: string;
  real_name_status: string;
  im_status: string;
  credits_balance?: number;
  billing_enabled?: boolean;
  credits_exempt?: boolean;
  permissions: string[];
  features: Record<string, boolean>;
}

export const imApi = {
  publicAuthConfig: () => req<any>('/api/auth/public-config'),
  me: () => req<AuthMe>('/api/auth/me'),
  login: (account: string, password: string, remember = true) =>
    req<any>('/api/auth/login', { method: 'POST', body: JSON.stringify({ account, password, remember }) }),
  register: (body: any) => req<any>('/api/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  sendSms: (phone: string, purpose: 'login' | 'register' = 'login') =>
    req<any>('/api/auth/sms/send', { method: 'POST', body: JSON.stringify({ phone, purpose }) }),
  loginPhone: (body: any) => req<any>('/api/auth/login-phone', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => req<any>('/api/auth/logout', { method: 'POST' }),

  getProfile: () => req<any>('/api/im/profile'),
  updateProfile: (body: any) => req<any>('/api/im/profile', { method: 'PATCH', body: JSON.stringify(body) }),

  // Channels
  listChannels: () => req<{ items: any[]; total: number }>('/api/im/channels'),
  createChannel: (body: any) => req<{ item: any }>('/api/im/channels', { method: 'POST', body: JSON.stringify(body) }),
  updateChannel: (cid: string, body: any) => req<{ item: any }>(`/api/im/channels/${encodeURIComponent(cid)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteChannel: (cid: string) => req<any>(`/api/im/channels/${encodeURIComponent(cid)}`, { method: 'DELETE' }),
  openDm: (target_type: 'user' | 'bot', target_id: string) =>
    req<{ item: any }>('/api/im/channels/dm', { method: 'POST', body: JSON.stringify({ target_type, target_id }) }),
  ensureCommunityGroup: (body: { source_object_type: string; source_object_id: string; title: string; external_notice?: any }) =>
    req<{ item: any }>('/api/im/community/ensure-group', { method: 'POST', body: JSON.stringify(body) }),
  markRead: (cid: string, last_msg_id = '') =>
    req<any>(`/api/im/channels/${encodeURIComponent(cid)}/read`, { method: 'POST', body: JSON.stringify({ last_msg_id }) }),
  setMute: (cid: string, muted: boolean) =>
    req<any>(`/api/im/channels/${encodeURIComponent(cid)}/mute`, { method: 'POST', body: JSON.stringify({ muted }) }),
  listMembers: (cid: string, signal?: AbortSignal) =>
    req<{ items: any[]; total: number }>(`/api/im/channels/${encodeURIComponent(cid)}/members`, { signal }),
  addMembers: (cid: string, body: { user_ids?: string[]; bot_ids?: string[] }) =>
    req<any>(`/api/im/channels/${encodeURIComponent(cid)}/members`, { method: 'POST', body: JSON.stringify(body) }),
  removeMember: (cid: string, member_type: string, member_id: string) =>
    req<any>(`/api/im/channels/${encodeURIComponent(cid)}/members/${encodeURIComponent(member_type)}/${encodeURIComponent(member_id)}`, { method: 'DELETE' }),
  listChannelFiles: (cid: string, signal?: AbortSignal) =>
    req<{ items: any[]; total: number }>(`/api/im/channels/${encodeURIComponent(cid)}/files`, { signal }),

  // Messages
  listMessages: (cid: string, signal?: AbortSignal) =>
    req<{ channel: any; items: any[]; bots: any[]; greeting: any }>(`/api/im/channels/${encodeURIComponent(cid)}/messages`, { signal }),
  recallMessage: (mid: string) => req<{ item: any }>(`/api/im/messages/${encodeURIComponent(mid)}/recall`, { method: 'POST' }),
  deleteMessage: (mid: string) => req<any>(`/api/im/messages/${encodeURIComponent(mid)}`, { method: 'DELETE' }),
  forwardMessage: (mid: string, target_channel_id: string) =>
    req<{ item: any }>(`/api/im/messages/${encodeURIComponent(mid)}/forward`, { method: 'POST', body: JSON.stringify({ target_channel_id }) }),
  pinMessage: (mid: string, pinned = true) =>
    req<{ item: any }>(`/api/im/messages/${encodeURIComponent(mid)}/pin`, { method: 'POST', body: JSON.stringify({ pinned }) }),
  searchMessages: (q: string, channel_id = '') => {
    const sp = new URLSearchParams({ q });
    if (channel_id) sp.set('channel_id', channel_id);
    return req<{ items: any[]; total: number }>(`/api/im/messages/search?${sp.toString()}`);
  },

  // Tasks & 「转为工作」
  promoteMessageToTask: (mid: string, body: { title?: string; assignee_bot_handle?: string; run_immediately?: boolean }) =>
    req<any>(`/api/im/messages/${encodeURIComponent(mid)}/promote-task`, { method: 'POST', body: JSON.stringify(body) }),
  listChannelTasks: (cid: string, signal?: AbortSignal) =>
    req<{ items: any[]; total: number }>(`/api/im/channels/${encodeURIComponent(cid)}/tasks`, { signal }),
  createChannelTask: (cid: string, body: { title: string; description?: string; assignee_bot_handle?: string; run_immediately?: boolean }) =>
    req<any>(`/api/im/channels/${encodeURIComponent(cid)}/tasks`, { method: 'POST', body: JSON.stringify(body) }),
  runTask: (tid: string, channel_id = '', card_msg_id = '') => {
    const sp = new URLSearchParams();
    if (channel_id) sp.set('channel_id', channel_id);
    if (card_msg_id) sp.set('card_msg_id', card_msg_id);
    return req<any>(`/api/im/tasks/${encodeURIComponent(tid)}/run?${sp.toString()}`, { method: 'POST' });
  },
  listAllTasks: () => req<{ items: any[]; total: number }>('/api/tasks'),

  // Digital Employees
  listBots: () => req<{ items: any[]; total: number; quota?: any }>('/api/im/bots'),
  createBot: (body: any) => req<{ item: any }>('/api/im/bots', { method: 'POST', body: JSON.stringify(body) }),
  updateBot: (bid: string, body: any) => req<{ item: any }>(`/api/im/bots/${encodeURIComponent(bid)}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteBot: (bid: string) => req<any>(`/api/im/bots/${encodeURIComponent(bid)}`, { method: 'DELETE' }),
  listKbSpaces: () => req<{ items: any[] }>('/api/kb/spaces').catch(() => ({ items: [] })),
  listWorkspaceFiles: () => req<{ items: any[] }>('/api/files/tree').catch(() => ({ items: [] })),
  uploadFile: async (file: File, dir = 'uploads', saveToKb = false) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('dir', dir);
    if (saveToKb) fd.append('save_to_kb', 'true');
    const token = getToken();
    const headers: Record<string, string> = { 'X-Argi-Lang': readUiLang() };
    if (token) headers.Authorization = `Bearer ${token}`;
    const resp = await fetch('/api/files/upload', { method: 'POST', headers, body: fd });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new ApiError(data?.message || `上传失败 (${resp.status})`, resp.status, data?.code || 'HTTP_ERROR');
    return data as { file: { path: string; name: string; size: number; mime?: string }; preview?: { kind?: string; meta_note?: string }; kb_doc?: any };
  },

  // Contacts & Friends
  orgContacts: () => req<{ tenant_name: string; allow_cross_tenant_social: boolean; users: any[]; bots: any[] }>('/api/im/contacts/org'),
  searchContacts: (q: string) => req<{ users: any[]; bots: any[]; allow_cross_tenant_social: boolean }>(`/api/im/contacts/search?q=${encodeURIComponent(q)}`),
  listFriends: () => req<{ items: any[]; total: number }>('/api/im/friends'),
  requestFriend: (body: { requester_type?: 'user' | 'bot'; requester_id?: string; target_type: 'user' | 'bot'; target_id: string; note?: string }) =>
    req<{ item: any }>('/api/im/friends/request', { method: 'POST', body: JSON.stringify(body) }),
  decideFriend: (fid: string, decision: 'accept' | 'reject' | 'block' | 'revoke') =>
    req<{ item: any }>(`/api/im/friends/${encodeURIComponent(fid)}/decide`, { method: 'POST', body: JSON.stringify({ decision }) }),

  // Reports & Notifications
  submitReport: (body: { target_type: 'message' | 'channel' | 'user' | 'bot'; target_id: string; channel_id?: string; reason: string; detail?: string }) =>
    req<{ item: any }>('/api/im/reports', { method: 'POST', body: JSON.stringify(body) }),
  listNotifications: () => req<{ items: any[]; unread: number }>('/api/notifications'),

  // Billing & Credits
  getBillingWallet: () => req<{ wallet: any; config: any; channels: any[]; sandbox_enabled: boolean; redeem_code_enabled: boolean }>('/api/billing/wallet'),
  getBillingPackages: () => req<{ packages: any[]; channels: any[]; sandbox_enabled: boolean; redeem_code_enabled: boolean; config: any }>('/api/billing/packages'),
  createPaymentOrder: (body: { package_id?: string; custom_amount_cny?: number; channel: string }) =>
    req<{ order: any; pay_info: any }>('/api/billing/orders', { method: 'POST', body: JSON.stringify(body) }),
  sandboxPayOrder: (orderNo: string) =>
    req<{ ok: boolean; already_paid: boolean; order: any; wallet: any }>(`/api/billing/orders/${encodeURIComponent(orderNo)}/sandbox-pay`, { method: 'POST' }),
  redeemCreditCode: (code: string) =>
    req<{ ok: boolean; code: string; credits: number; wallet: any }>('/api/billing/redeem', { method: 'POST', body: JSON.stringify({ code }) }),

  // Batch 1 & 4: Demo Org, Pack Approval Card Sync & Multi-Agent Team Collaboration
  getDemoAccounts: () =>
    req<{ accounts: Array<{ id: string; username: string; display_name: string; department: string; job_title: string; argi_id: string; password: string }>; default_password: string }>('/api/im/demo/accounts'),
  seedDemoOrg: (reset = false) =>
    req<{ ok: boolean; accounts: any[]; bots: any[]; group_channel_id: string; group_name: string; demo_password: string }>('/api/im/demo/seed', {
      method: 'POST',
      body: JSON.stringify({ reset }),
    }),
  decidePackApproval: (body: {
    pack_slug: string;
    deliverable_id: string;
    decision: 'approve' | 'reject';
    payload_hash?: string;
    note?: string;
    channel_id?: string;
    message_id?: string;
  }) => req<{ ok: boolean; deliverable: any }>('/api/im/pack-approval/decide', { method: 'POST', body: JSON.stringify(body) }),
  collaborateTeam: (body: { goal: string; channel_id?: string; lead_bot_id?: string; member_bot_ids?: string[] }) =>
    req<{ run: any }>('/api/teams/collaborate', { method: 'POST', body: JSON.stringify(body) }),

  // IM P1/P2: Quotas, Reconcile, Bot Links & Relay Fuse, Seats, 1v1 WebRTC Calls
  getMyQuotas: () => req<any>('/api/im/quotas/me'),
  reconcileChannelTasks: (cid: string) =>
    req<{ ok: boolean; checked: number; updated: number; unknown_count: number; items: any[] }>(
      `/api/im/channels/${encodeURIComponent(cid)}/tasks/reconcile`,
      { method: 'POST' },
    ),
  listBotLinks: () => req<{ items: any[]; total: number }>('/api/im/bot-links'),
  createBotLink: (body: { bot_a_id: string; bot_b_id: string; max_relay_rounds?: number }) =>
    req<{ item: any }>('/api/im/bot-links', { method: 'POST', body: JSON.stringify(body) }),
  decideBotLink: (linkId: string, decision: 'approve' | 'revoke') =>
    req<{ item: any }>(`/api/im/bot-links/${encodeURIComponent(linkId)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),
  runBotRelay: (cid: string, body: { bot_a_id: string; bot_b_id: string; topic: string; requested_rounds?: number }) =>
    req<{ ok: boolean; fused: boolean; executed_rounds: number; max_rounds: number; messages: any[] }>(
      `/api/im/channels/${encodeURIComponent(cid)}/bot-relay`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
  setMemberSeat: (cid: string, memberType: 'user' | 'bot', memberId: string, agentSeat: '' | 'host' | 'executor' | 'reviewer') =>
    req<{ item: any }>(
      `/api/im/channels/${encodeURIComponent(cid)}/members/${memberType}/${encodeURIComponent(memberId)}/seat`,
      { method: 'PATCH', body: JSON.stringify({ agent_seat: agentSeat }) },
    ),
  getChannelP2Settings: (cid: string, signal?: AbortSignal) =>
    req<{ channel_id: string; auto_card_on_mention: boolean; relay_max_rounds: number }>(
      `/api/im/channels/${encodeURIComponent(cid)}/p2-settings`,
      { signal },
    ),
  updateChannelP2Settings: (cid: string, body: { auto_card_on_mention?: boolean; relay_max_rounds?: number }) =>
    req<{ channel_id: string; auto_card_on_mention: boolean; relay_max_rounds: number }>(
      `/api/im/channels/${encodeURIComponent(cid)}/p2-settings`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),
  getCallConfig: () => req<{ provider_mode: string; ice_servers: RTCIceServer[] }>('/api/im/calls/config'),
  startCall: (body: { channel_id: string; call_type: 'audio' | 'video'; offer_sdp: string }) =>
    req<{ item: any; ice_servers: RTCIceServer[] }>('/api/im/calls/start', { method: 'POST', body: JSON.stringify(body) }),
  pollIncomingCalls: () => req<{ items: any[]; total: number }>('/api/im/calls/incoming'),
  getCallState: (callId: string) => req<{ item: any }>(`/api/im/calls/${encodeURIComponent(callId)}`),
  signalCall: (callId: string, body: { action: 'answer' | 'ice' | 'reject' | 'end' | 'missed'; sdp?: string; ice_candidate?: any }) =>
    req<{ item: any }>(`/api/im/calls/${encodeURIComponent(callId)}/signal`, { method: 'POST', body: JSON.stringify(body) }),
};

export interface ImStreamHandlers {
  onUserMessage?: (msg: any, targets: any[]) => void;
  onBotStart?: (info: { temp_id: string; bot_id: string; handle: string; name: string; avatar_color: string; role_title: string }) => void;
  onBotDelta?: (info: { temp_id: string; bot_id: string; handle: string; text: string }) => void;
  onBotDone?: (info: { temp_id: string; bot_id: string; handle: string; message: any }) => void;
  onEnd?: () => void;
  onError?: (err: Error) => void;
}

export function streamChannelMessage(
  channelId: string,
  payload: { content: string; invoke_bots?: boolean; reply_to_msg_id?: string; msg_type?: string; meta?: Record<string, any>; file_refs?: string[] },
  handlers: ImStreamHandlers,
): () => void {
  const controller = new AbortController();
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Argi-Lang': readUiLang(),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  (async () => {
    try {
      const resp = await fetch(`/api/im/channels/${encodeURIComponent(channelId)}/messages/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          content: payload.content,
          invoke_bots: payload.invoke_bots ?? true,
          reply_to_msg_id: payload.reply_to_msg_id || '',
          msg_type: payload.msg_type || 'text',
          meta: payload.meta || {},
          file_refs: payload.file_refs || [],
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        let msg = `发送失败 (${resp.status})`;
        let code = 'HTTP_ERROR';
        try {
          const j = await resp.json();
          if (j?.message) msg = j.message;
          if (j?.code) code = j.code;
        } catch {
          // ignore
        }
        throw new ApiError(msg, resp.status, code);
      }
      if (!resp.body) {
        handlers.onEnd?.();
        return;
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buf = '';
      let evName = '';
      let evData = '';

      const flush = () => {
        if (!evData) return;
        const name = evName || 'message';
        const raw = evData;
        evName = '';
        evData = '';
        try {
          const parsed = JSON.parse(raw);
          if (name === 'user_message') handlers.onUserMessage?.(parsed.message, parsed.targets || []);
          else if (name === 'bot_start') handlers.onBotStart?.(parsed);
          else if (name === 'bot_delta') handlers.onBotDelta?.(parsed);
          else if (name === 'bot_done') handlers.onBotDone?.(parsed);
          else if (name === 'end') handlers.onEnd?.();
        } catch {
          // ignore partial JSON
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() ?? '';
        for (const line of lines) {
          if (line === '') {
            flush();
          } else if (line.startsWith('event:')) {
            evName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            const chunk = line.slice(5).trimStart();
            evData = evData ? `${evData}\n${chunk}` : chunk;
          }
        }
      }
      flush();
      handlers.onEnd?.();
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      handlers.onError?.(e instanceof Error ? e : new Error(String(e)));
    }
  })();

  return () => controller.abort();
}
