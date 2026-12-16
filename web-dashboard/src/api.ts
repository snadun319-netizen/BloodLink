const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
interface LoginResult {
  accessToken?: string;
  refreshToken?: string;
  user?: { id: number; email: string; role: string; mustChangePassword?: boolean; mfaEnabled?: boolean };
  mfaRequired?: boolean;
  mfaEnrollmentRequired?: boolean;
  challengeToken?: string;
  qrDataUrl?: string;
  manualKey?: string;
  recoveryCodes?: string[];
}
export class MfaRequiredError extends Error {
  readonly mfaEnrollmentRequired: boolean;
  readonly challengeToken: string;
  readonly qrDataUrl?: string;
  readonly manualKey?: string;
  constructor(data: { mfaEnrollmentRequired: boolean; challengeToken: string; qrDataUrl?: string; manualKey?: string }) {
    super(data.mfaEnrollmentRequired ? 'Set up administrator two-factor authentication to continue.' : 'Enter your two-factor authentication code.');
    this.mfaEnrollmentRequired = data.mfaEnrollmentRequired;
    this.challengeToken = data.challengeToken;
    this.qrDataUrl = data.qrDataUrl;
    this.manualKey = data.manualKey;
  }
}
export class Api {
  readonly email: string;
  readonly role: string;
  readonly mustChangePassword: boolean;
  private expired: () => void;
  private accessToken = '';
  private refreshToken = '';
  private refreshWork: Promise<void> | null = null;
  private closed = false;
  private constructor(email: string, expired: () => void, tokens: LoginResult) {
    this.email = tokens.user!.email || email; this.expired = expired;
    this.role = tokens.user!.role; this.mustChangePassword = !!tokens.user!.mustChangePassword;
    this.accessToken = tokens.accessToken!; this.refreshToken = tokens.refreshToken!;
  }
  static async login(email: string, password: string, expired: () => void) {
    const result = await fetchJson<LoginResult>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
    if (result?.mfaRequired && typeof result.challengeToken === 'string') {
      throw new MfaRequiredError({
        mfaEnrollmentRequired: !!result.mfaEnrollmentRequired,
        challengeToken: result.challengeToken,
        qrDataUrl: result.qrDataUrl,
        manualKey: result.manualKey,
      });
    }
    if (!result?.user || typeof result.user.email !== 'string' || typeof result.user.role !== 'string'
      || typeof result.accessToken !== 'string' || !result.accessToken || typeof result.refreshToken !== 'string' || !result.refreshToken) {
      throw new Error('We could not complete sign-in. Please try again.');
    }
    if (!['admin', 'bloodbank_staff', 'hospital_staff'].includes(result.user.role)) {
      await fetchJson('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: result.refreshToken }) }).catch(() => {});
      throw new Error('This portal is for blood bank, hospital and platform administrators. Donors should sign in using the mobile app.');
    }
    return new Api(result.user.email, expired, result);
  }
  static async verifyMfaLogin(challengeToken: string, code: string, expired: () => void) {
    const result = await fetchJson<LoginResult>('/auth/mfa/verify-login', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code }),
    });
    if (!result?.user || typeof result.user.email !== 'string' || typeof result.accessToken !== 'string' || typeof result.refreshToken !== 'string') {
      throw new Error('We could not verify your MFA code. Please try again.');
    }
    return new Api(result.user.email, expired, result);
  }
  static async verifyMfaEnrollment(challengeToken: string, code: string, expired: () => void) {
    const result = await fetchJson<LoginResult>('/auth/mfa/verify-enrollment', {
      method: 'POST',
      body: JSON.stringify({ challengeToken, code }),
    });
    if (!result?.user || typeof result.user.email !== 'string' || typeof result.accessToken !== 'string' || typeof result.refreshToken !== 'string') {
      throw new Error('We could not complete MFA setup. Please try again.');
    }
    return {
      api: new Api(result.user.email, expired, result),
      recoveryCodes: Array.isArray(result.recoveryCodes) ? result.recoveryCodes : [],
    };
  }
  static async resetAdminMfa(email: string, password: string, recoveryCode: string) {
    return fetchJson<{ mfaEnrollmentRequired: boolean; challengeToken: string; qrDataUrl: string; manualKey: string }>('/auth/mfa/reset', {
      method: 'POST',
      body: JSON.stringify({ email, password, recoveryCode }),
    });
  }
  async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    if (this.closed) throw new Error('Session has ended. Sign in again.');
    const originalToken = this.accessToken;
    const options = () => ({ method, headers: { Authorization: `Bearer ${this.accessToken}` }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    try { return await fetchJson<T>(path, options()); }
    catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      if (this.accessToken !== originalToken) return fetchJson<T>(path, options());
      try {
        if (!this.refreshWork) {
          this.refreshWork = fetchJson<LoginResult>('/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken: this.refreshToken }) })
            .then(pair => {
              if (typeof pair.accessToken !== 'string' || !pair.accessToken || typeof pair.refreshToken !== 'string' || !pair.refreshToken) throw new Error('We could not renew your session. Please try again.');
              if (!this.closed) { this.accessToken = pair.accessToken; this.refreshToken = pair.refreshToken; }
            })
            .finally(() => { this.refreshWork = null; });
        }
        await this.refreshWork;
      } catch (refreshError) {
        if (refreshError instanceof ApiError && [401, 403].includes(refreshError.status)) {
          this.closed = true; this.accessToken = ''; this.refreshToken = ''; this.expired();
          throw new Error('Your session has expired. Please sign in again.');
        }
        throw refreshError;
      }
      if (this.closed) throw new Error('Session has ended. Sign in again.');
      return fetchJson<T>(path, options());
    }
  }
  async logout() {
    if (this.refreshWork) await this.refreshWork.catch(() => {});
    await fetchJson('/auth/logout', { method: 'POST', body: JSON.stringify({ refreshToken: this.refreshToken }) });
    this.closed = true; this.accessToken = ''; this.refreshToken = '';
  }
  async downloadDocument(path: string): Promise<Blob> {
    if (!/^\/api\/documents\/[a-f0-9-]{36}$/i.test(path) && !/^\/api\/institution\/camps\/flyer\/[a-f0-9-]{36}$/i.test(path)) {
      throw new Error('This document is unavailable. Refresh the page and try again.');
    }
    // Refresh through the same coalesced session flow before fetching binary data.
    await this.request('/auth/me');
    try {
      const response = await fetch(BASE + path.slice('/api'.length), { headers: { Authorization: `Bearer ${this.accessToken}` }, signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new ApiError(userErrorMessage(response.status, null, 'GET'), response.status);
      return await response.blob();
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new Error(connectionErrorMessage(error, 'GET'));
    }
  }
  async uploadFile<T>(path: string, formData: FormData): Promise<T> {
    if (this.closed) throw new Error('Session has ended. Sign in again.');
    await this.request('/auth/me');
    try {
      const response = await fetch(BASE + path, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.accessToken}` },
        body: formData,
        signal: AbortSignal.timeout(30000),
      });
      const text = await response.text();
      let data: unknown = null;
      try { data = text ? JSON.parse(text) : null; } catch { /* Non-JSON error */ }
      if (!response.ok) {
        const message = typeof data === 'object' && data && 'error' in data ? (data as { error: unknown }).error : null;
        throw new ApiError(userErrorMessage(response.status, message, 'POST', path), response.status);
      }
      return data as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new Error(connectionErrorMessage(error, 'POST'));
    }
  }
}
class ApiError extends Error { readonly status: number; constructor(message: string, status: number) { super(message); this.status = status; } }

const unavailable = 'BloodLink is temporarily unavailable. Please try again in a moment.';
const unconfirmedChange = 'We could not confirm whether your change was saved. Refresh the page to check before trying again.';
const checkDetails = 'Some details need attention. Check the information you entered and try again.';

function userErrorMessage(status: number, serverMessage: unknown, method: string, path = ''): string {
  // Gateways may return HTML or technical error text. Keep server details out of
  // the UI, while preserving useful validation and permission messages.
  if (status >= 500 || status === 408) {
    if (path === '/auth/login') return 'Sign-in is temporarily unavailable. Please try again in a moment.';
    if (method !== 'GET' && !path.startsWith('/auth/')) return unconfirmedChange;
    if ([408, 504].includes(status)) return 'BloodLink is taking longer than expected to respond. Please try again in a moment.';
    return unavailable;
  }
  const message = typeof serverMessage === 'string' ? serverMessage.trim() : '';
  const replacements: Record<string, string> = {
    'Invalid JSON': checkDetails,
    'Invalid request data': checkDetails,
    'Invalid ID': 'We could not find that record. Refresh the page and try again.',
    'Endpoint not found': 'This information is unavailable. Refresh the page and try again.',
    'No token provided': 'Please sign in to continue.',
    'Invalid or expired token': 'Your session has expired. Please sign in again.',
    'Invalid credentials': 'The email or password is incorrect. Check them and try again.',
    'Insufficient permissions': 'You do not have permission to do that. Contact your administrator if you need access.',
    'Concurrent update; retry the operation': 'This information was changed by someone else. Refresh the page and try again.',
    'Request body too large': 'There is too much information in this request. Reduce it and try again.',
    'Unsupported request encoding': 'We could not read this submission. Refresh the page and try again.',
    'Invalid multipart upload': 'We could not upload this file. Select the file again and retry.',
  };
  if (replacements[message]) return replacements[message];
  if (message && message.length <= 2000 && !/[<>]|\b(?:HTTP|SQLSTATE|TypeError|ReferenceError|SyntaxError|ECONNREFUSED|ECONNRESET|ETIMEDOUT)\b|\b(?:error|failed)\s*\(?[45]\d{2}\b/i.test(message)) return message;
  switch (status) {
    case 400: case 422: return checkDetails;
    case 401: return path === '/auth/login' ? 'We could not sign you in. Check your email and password and try again.' : 'Please sign in to continue.';
    case 403: return 'You do not have permission to do that. Contact your administrator if you need access.';
    case 404: return 'We could not find this information. Refresh the page and try again.';
    case 409: return 'This information has changed. Refresh the page and try again.';
    case 413: return 'This file is too large. Choose a smaller file and try again.';
    case 415: return 'This file format is not supported. Choose another file and try again.';
    case 423: return 'This account is temporarily locked. Please try again later.';
    case 429: return 'You have made several requests in a short time. Please wait a few minutes and try again.';
    default: return 'We could not complete this request. Please try again.';
  }
}

function connectionErrorMessage(error: unknown, method: string, path = ''): string {
  if (method !== 'GET' && !path.startsWith('/auth/')) return unconfirmedChange;
  if (error instanceof Error && error.name === 'TimeoutError') return 'BloodLink is taking longer than expected to respond. Please try again in a moment.';
  return 'We could not connect to BloodLink. Check your connection and try again.';
}

async function fetchJson<T>(path: string, options: RequestInit): Promise<T> {
  // Reads can recover from a brief restart or dropped connection. Never replay
  // login, token rotation or writes: the server may already have applied them.
  const method = (options.method || 'GET').toUpperCase();
  const retries = method === 'GET' ? 2 : 0;
  for (let attempt = 0; ; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, attempt * 500));
    let response: Response;
    let data;
    try {
      response = await fetch(BASE + path, {
        ...options, signal: AbortSignal.timeout(15000),
        headers: { 'Content-Type': 'application/json', ...options.headers },
      });
      // Read the body inside the try block so a dropped response also recovers.
      const text = await response.text();
      try { data = JSON.parse(text); } catch { data = null; }
    } catch (error) {
      if (attempt < retries) continue;
      throw new Error(connectionErrorMessage(error, method, path));
    }
    if (!response.ok) {
      if (attempt < retries && [500, 502, 503, 504].includes(response.status)) continue;
      throw new ApiError(userErrorMessage(response.status, data?.error, method, path), response.status);
    }
    if (data === null) throw new Error(method === 'GET' ? 'We could not load this information. Refresh the page and try again.' : userErrorMessage(502, null, method, path));
    return data as T;
  }
}
