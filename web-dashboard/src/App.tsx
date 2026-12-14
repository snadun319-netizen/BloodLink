import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, NavLink, Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { Check, Eye, EyeOff, ChevronRight, CircleHelp, Clock3, LayoutDashboard, LogOut, Menu, RefreshCw, ShieldCheck, Users, X, AlertCircle, LoaderCircle } from 'lucide-react';
import { Building2, ClipboardCheck } from 'lucide-react';
import { Api, MfaRequiredError } from './api';
import { Dashboard } from './context';
import { Brand, Modal, WorkspaceSidebar } from './components';
import { OverviewPage, BanksPage, BankAccountsPage } from './pages';
import { InstitutionPortal } from './institution/InstitutionPortal';
import { RequestReviewsPage } from './RequestReviewsPage';
import { DonorSuspensionsPage } from './DonorSuspensionsPage';
import type { Snapshot, Organization, BankAccount, AccountCredentials, Overview, BloodRequest } from './types';
import './App.css';

async function snapshot(api: Api): Promise<Snapshot> {
  const [organizations, accounts, overview, requests] = await Promise.all([
    api.request<{ organizations: Organization[] }>('/admin/organizations'), api.request<{ accounts: BankAccount[] }>('/admin/bank-accounts'),
    api.request<Overview>('/admin/network-overview'),
    api.request<{ requests: BloodRequest[] }>('/admin/blood-requests'),
  ]);
  return { organizations: organizations.organizations, accounts: accounts.accounts, overview, requests: requests.requests };
}
function Login({ onSession, notice }: { onSession: (api: Api | null) => void; notice: string }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(notice);
  const [mfa, setMfa] = useState<{ enrollment: boolean; challengeToken: string; qrDataUrl?: string; manualKey?: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [pendingApi, setPendingApi] = useState<Api | null>(null);
  const [resetMode, setResetMode] = useState(false);
  const [resetRecoveryCode, setResetRecoveryCode] = useState('');

  if (recoveryCodes && pendingApi) {
    return <div className="login-layout"><section className="login-story"><Brand subtitle="Sri Lanka's blood donation network" /><div className="login-story-content"><h1>Save your recovery codes.</h1><p>Each code works once if you ever lose access to your authenticator app.</p></div></section>
      <main className="login-panel"><div className="login-card"><span className="login-shield"><ShieldCheck size={24} /></span><h2>Recovery codes</h2><p>Store these codes in a safe place. They will not be shown again.</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', margin: '16px 0', fontFamily: 'monospace', fontSize: '14px' }}>
          {recoveryCodes.map(code => <div key={code} style={{ padding: '8px 10px', border: '1px solid #E2E8F0', borderRadius: '8px', textAlign: 'center', fontWeight: 600 }}>{code}</div>)}
        </div>
        <button className="button primary full-width" type="button" onClick={() => onSession(pendingApi)}>I have saved my recovery codes</button>
      </div></main></div>;
  }

  if (mfa) {
    return <div className="login-layout"><section className="login-story"><Brand subtitle="Sri Lanka's blood donation network" /><div className="login-story-content"><h1>Administrator verification.</h1><p>Two-factor authentication protects donor records and network approvals.</p></div></section>
      <main className="login-panel"><div className="login-card"><span className="login-shield"><ShieldCheck size={24} /></span>
        <h2>{mfa.enrollment ? 'Set up authenticator' : resetMode ? 'Reset authenticator' : 'Two-factor verification'}</h2>
        <p>{mfa.enrollment ? 'Scan the QR code with Google Authenticator, Microsoft Authenticator, or Authy, then enter the 6-digit code.' : resetMode ? 'Enter your password and an unused recovery code to enroll a new authenticator.' : 'Enter the 6-digit code from your authenticator app or an 8-character recovery code.'}</p>
        {error && <div className="error-message" role="alert"><AlertCircle size={17} />{error}</div>}
        {mfa.enrollment && mfa.qrDataUrl && <div style={{ textAlign: 'center', margin: '12px 0' }}>
          <img src={mfa.qrDataUrl} alt="Authenticator QR code" width={180} height={180} style={{ borderRadius: '10px', border: '1px solid #E2E8F0' }} />
          {mfa.manualKey && <p className="muted" style={{ fontFamily: 'monospace', fontSize: '12px', marginTop: '6px', wordBreak: 'break-all' }}>Manual key: {mfa.manualKey}</p>}
        </div>}
        {resetMode ? <form onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError('');
          try {
            const next = await Api.resetAdminMfa(email.trim(), password, resetRecoveryCode.trim());
            setResetMode(false); setResetRecoveryCode(''); setMfaCode('');
            setMfa({ enrollment: true, challengeToken: next.challengeToken, qrDataUrl: next.qrDataUrl, manualKey: next.manualKey });
          } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>
          <label>Unused recovery code<input type="text" required placeholder="XXXX-XXXX" value={resetRecoveryCode} onChange={event => setResetRecoveryCode(event.target.value)} /></label>
          <button className="button primary full-width" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : 'Reset MFA device'}</button>
          <button className="text-button" type="button" style={{ marginTop: '10px' }} onClick={() => { setResetMode(false); setError(''); }}>Back to code verification</button>
        </form> : <form onSubmit={async event => {
          event.preventDefault(); setBusy(true); setError('');
          try {
            if (mfa.enrollment) {
              const res = await Api.verifyMfaEnrollment(mfa.challengeToken, mfaCode.trim(), () => onSession(null));
              setPendingApi(res.api); setRecoveryCodes(res.recoveryCodes);
            } else {
              onSession(await Api.verifyMfaLogin(mfa.challengeToken, mfaCode.trim(), () => onSession(null)));
            }
          } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>
          <label>{mfa.enrollment ? '6-digit authenticator code' : 'Authenticator or recovery code'}
            <input type="text" autoComplete="one-time-code" required maxLength={16} placeholder={mfa.enrollment ? '123456' : '123456 or XXXX-XXXX'} value={mfaCode} onChange={event => setMfaCode(event.target.value)} />
          </label>
          <button className="button primary full-width" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : 'Verify and sign in'}</button>
        </form>}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', gap: '8px' }}>
          <button className="text-button" type="button" onClick={() => { setMfa(null); setMfaCode(''); setResetMode(false); setError(''); }}>Use another account</button>
          {!mfa.enrollment && !resetMode && <button className="text-button" type="button" onClick={() => { setResetMode(true); setError(''); }}>Lost authenticator?</button>}
        </div>
      </div></main></div>;
  }

  return <div className="login-layout"><section className="login-story"><Brand subtitle="Sri Lanka's blood donation network" /><div className="login-story-content"><h1>Every donation.<br />A coordinated effort.</h1><p>The workspace for the teams connecting blood donors with the people who need them.</p><div className="login-network"><Building2 size={22} /><span>Blood banks and hospitals</span><ShieldCheck size={22} /><span>Network administration</span></div></div><div className="login-footnote">BloodLink <span>Healthcare coordination in Sri Lanka</span></div></section>
    <main className="login-panel"><div className="login-card"><span className="login-shield"><ShieldCheck size={24} /></span><h2>Welcome back</h2><p>Sign in to your BloodLink workspace.</p>
      {error && <div className="error-message" role="alert"><AlertCircle size={17} />{error}</div>}
      <form onSubmit={async event => { event.preventDefault(); setBusy(true); setError(''); try { onSession(await Api.login(email.trim(), password, () => onSession(null))); } catch (err) { if (err instanceof MfaRequiredError) { setMfa({ enrollment: err.mfaEnrollmentRequired, challengeToken: err.challengeToken, qrDataUrl: err.qrDataUrl, manualKey: err.manualKey }); } else { setError((err as Error).message); } } finally { setBusy(false); } }}>
        <label>Email address<input name="email" type="email" autoComplete="username" required maxLength={255} placeholder="admin@your-organization.lk" value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label htmlFor="login-password">Password</label><div className="password-field"><input id="login-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} placeholder="Enter your password" value={password} onChange={event => setPassword(event.target.value)} /><button className="icon-button" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>
        <button className="button primary full-width" type="submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <>Sign in securely</>}</button>
      </form><div className="login-restricted"><ShieldCheck size={15} />Use the account provided by your administrator</div>
    </div></main></div>;
}
const navigation = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true }, { to: '/admin/bank-accounts', label: 'Bank accounts', icon: Users },
  { to: '/admin/blood-banks', label: 'Blood banks', icon: Building2 },
  { to: '/admin/blood-requests', label: 'Request approvals', icon: ClipboardCheck },
  { to: '/admin/donor-suspensions', label: 'Donor suspensions', icon: ShieldCheck },
];
function Portal({ api, onLogout }: { api: Api; onLogout: () => void }) {
  const [credentials, setCredentials] = useState<Record<number, AccountCredentials>>({});
  const rememberCredentials = (id: number, value: AccountCredentials) => setCredentials(current => ({ ...current, [id]: value }));
  const forgetCredentials = (id: number) => setCredentials(current => { const next = { ...current }; delete next[id]; return next; });
  const [data, setData] = useState<Snapshot | null>(null); const [error, setError] = useState('');
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState(false); const [toast, setToast] = useState('');
  const [help, setHelp] = useState(false); const [mfaModal, setMfaModal] = useState(false); const [mfaStatus, setMfaStatus] = useState<{ remainingRecoveryCodes: number } | null>(null);
  const [mfaPassword, setMfaPassword] = useState(''); const [mfaToken, setMfaToken] = useState(''); const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [mobile, setMobile] = useState(false); const [loadedAt, setLoadedAt] = useState('');
  const location = useLocation();
  const refresh = useCallback(async () => {
    setLoading(true); setError('');
    try { setData(await snapshot(api)); setLoadedAt(new Date().toISOString()); }
    catch (err) { setError((err as Error).message); throw err; } finally { setLoading(false); }
  }, [api]);
  useEffect(() => { void refresh().catch(() => {}); }, [refresh]);
  useEffect(() => { setMobile(false); }, [location.pathname]);
  useEffect(() => { if (toast) { const id = setTimeout(() => setToast(''), 5000); return () => clearTimeout(id); } }, [toast]);
  async function mutate<T = unknown>(path: string, body: unknown, message: string, method = 'PATCH'): Promise<T> {
    setBusy(true); setError('');
    try { const result = await api.request<T>(path, method, body); setToast(message); await refresh().catch(() => {}); return result; }
    catch (err) { setError((err as Error).message); throw err; } finally { setBusy(false); }
  }
  const current = navigation.find(item => item.end ? location.pathname === item.to : location.pathname.startsWith(item.to));
  const pendingRequests = data?.requests.filter(r => r.approval_status === 'Pending' && r.status === 'Active').length || 0;
  return <div className="app-layout">
    <WorkspaceSidebar open={mobile} onClose={() => setMobile(false)}><Link to="/admin" className="brand-link" aria-label="BloodLink overview"><Brand /></Link><div className="workspace-label"><ShieldCheck size={15} /><span>Super admin workspace</span></div><nav aria-label="Main navigation">{navigation.map(item => <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-item ${isActive ? 'nav-active' : ''}`}><item.icon size={19} /><span>{item.label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom"><div className="profile"><span className="avatar">SA</span><div><strong>Super administrator</strong><small title={api.email}>{api.email}</small></div><button className="icon-button" aria-label="Sign out" disabled={busy} onClick={async () => { setBusy(true); try { await api.logout(); onLogout(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); } }}><LogOut size={17} /></button></div></div>
    </WorkspaceSidebar>
    <div className="main-layout"><header className="topbar"><div className="breadcrumb"><button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={mobile} onClick={event => { event.currentTarget.focus(); setMobile(!mobile); }}><Menu size={20} /></button><span>BloodLink</span><ChevronRight size={14} /><strong>{current?.label || 'Overview'}</strong></div><div className="topbar-actions"><button className="icon-button" aria-label="MFA security settings" onClick={async () => { setMfaModal(true); setNewCodes(null); try { setMfaStatus(await api.request<{ remainingRecoveryCodes: number }>('/auth/mfa/status')); } catch {} }}><ShieldCheck size={19} /></button><button className="icon-button" aria-label="Workspace guide" onClick={() => setHelp(true)}><CircleHelp size={19} /></button><span className="topbar-divider" /><div className="topbar-account"><strong>Super admin</strong><small>Network workspace</small></div><span className="avatar avatar-small">SA</span></div></header>
      <main className="main-content">
        <div className="data-toolbar"><span><span className={`pulse-dot ${error ? 'dot-warning' : ''}`} />{loading ? 'Loading network data…' : error ? 'Data needs attention' : 'Network up to date'}{loadedAt && !loading && <small> · Updated {new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit' }).format(new Date(loadedAt))}</small>}</span><button className="text-button" disabled={loading || busy} onClick={() => void refresh().catch(() => {})}><RefreshCw size={14} className={loading ? 'spin' : ''} />Refresh</button></div>
        {error && <div className="error-message" role="alert"><AlertCircle size={18} /><span>{error}</span><button className="text-button" onClick={() => void refresh().catch(() => {})}>Retry</button></div>}
        {pendingRequests > 0 && <Link className="info-banner request-queue-banner" to="/admin/blood-requests"><ClipboardCheck size={19} /><p><strong>{pendingRequests} blood {pendingRequests === 1 ? 'request needs' : 'requests need'} approval.</strong> Review before publishing to donor mobile apps.</p><ChevronRight size={18} /></Link>}
        {data ? <Dashboard.Provider value={{ data, api, busy, mutate, credentials, rememberCredentials, forgetCredentials }}><Routes><Route path="/admin" element={<OverviewPage />} /><Route path="/admin/blood-banks" element={<BanksPage />} /><Route path="/admin/blood-requests" element={<RequestReviewsPage />} /><Route path="/admin/donor-suspensions" element={<DonorSuspensionsPage />} /><Route path="/admin/bank-accounts" element={<BankAccountsPage />} /><Route path="*" element={<Navigate to="/admin" replace />} /></Routes></Dashboard.Provider> : <div className="initial-loading">{loading ? <><LoaderCircle className="spin" size={30} /><h2>Loading your workspace</h2><p>Getting the latest network information.</p></> : <><AlertCircle size={30} /><h2>Workspace unavailable</h2><p>Check your connection and use Retry above.</p></>}</div>}
        <footer className="page-footer"><span>BloodLink <span> / </span> Network administration</span><span><Clock3 size={12} />All times in Sri Lanka (UTC+05:30)</span></footer>
      </main>
    </div>{toast && <div className="toast" role="status"><span><Check size={18} /></span>{toast}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16} /></button></div>}
    {help && <Modal title="Your admin workspace" subtitle="Manage the network with the right level of access." onClose={() => setHelp(false)}><div className="modal-body guide"><p><strong>Blood banks:</strong> Create a login in Bank accounts first, then select that account when registering a blood bank or branch. Institution registrations are reviewed from Blood banks.</p><p><strong>Donor documents:</strong> The blood bank admin reviews documents submitted by donors in its district from the Donor approvals page.</p><p><strong>Access:</strong> Suspending an institution blocks its staff access immediately. Reactivation requires staff to sign in again.</p><p><strong>Bank accounts:</strong> Create the initial email and password before adding a bank. After linking the account, copy its credentials for the bank contact. The bank changes its password and manages teammates in its own dashboard.</p><p className="muted">Live data updates when you refresh. Signing out or reloading clears this browser session.</p></div><div className="modal-footer"><button className="button primary" onClick={() => setHelp(false)}>Got it</button></div></Modal>}
    {mfaModal && <Modal title="Administrator MFA security" subtitle={mfaStatus ? `Unused recovery codes: ${mfaStatus.remainingRecoveryCodes}` : 'TOTP two-factor authentication is active.'} onClose={() => setMfaModal(false)}>
      <div className="modal-body form-stack">
        {newCodes ? <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontFamily: 'monospace' }}>
          {newCodes.map(c => <div key={c} style={{ padding: '6px 8px', border: '1px solid #E2E8F0', borderRadius: '6px', textAlign: 'center', fontWeight: 600 }}>{c}</div>)}
        </div> : <>
          <label>Current password<input type="password" value={mfaPassword} onChange={e => setMfaPassword(e.target.value)} /></label>
          <label>6-digit authenticator code<input type="text" placeholder="123456" value={mfaToken} onChange={e => setMfaToken(e.target.value)} /></label>
        </>}
      </div>
      <div className="modal-footer">
        {!newCodes && <button className="button secondary" disabled={busy || !mfaPassword || !mfaToken} onClick={async () => {
          setBusy(true); setError('');
          try {
            const res = await api.request<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes', 'POST', { password: mfaPassword, code: mfaToken });
            setNewCodes(res.recoveryCodes); setMfaPassword(''); setMfaToken('');
          } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>Regenerate recovery codes</button>}
        {!newCodes && <button className="button danger" disabled={busy || !mfaPassword || !mfaToken} onClick={async () => {
          setBusy(true); setError('');
          try {
            await api.request('/auth/mfa/disable', 'POST', { password: mfaPassword, code: mfaToken });
            setMfaModal(false); onLogout();
          } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
        }}>Disable & re-enroll</button>}
        <button className="button primary" onClick={() => setMfaModal(false)}>Close</button>
      </div>
    </Modal>}
  </div>;
}
function Workspace() {
  const navigate = useNavigate();
  const [session, setSession] = useState<Api | null>(null); const [notice, setNotice] = useState('');
  const logout = () => { setSession(null); setNotice(''); navigate('/'); };
  if (session?.mustChangePassword) return <PasswordChange api={session} onChanged={() => { setSession(null); setNotice('Password updated. Sign in with your new password.'); }} onLogout={logout} />;
  return session ? session.role === 'admin' ? <Portal api={session} onLogout={logout} /> : <InstitutionPortal api={session} onLogout={logout} /> : <Login notice={notice} onSession={api => { setSession(api); setNotice(api ? '' : 'Your session has expired. Please sign in again.'); if (api) navigate(api.role === 'admin' ? '/admin' : '/bank'); }} />;
}
function PasswordChange({ api, onChanged, onLogout }: { api: Api; onChanged: () => void; onLogout: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  return <main className="password-change-page"><div className="card password-change-card"><Brand subtitle="SECURE YOUR ACCOUNT" /><h1>Make this account yours</h1><p>Replace the temporary password supplied by your administrator to open your workspace.</p><form className="form-stack" onSubmit={async event => {
    event.preventDefault(); const fields = Object.fromEntries(new FormData(event.currentTarget)); setBusy(true); setError('');
    try { await api.request('/auth/change-password', 'POST', fields); onChanged(); } catch (failure) { setError((failure as Error).message); } finally { setBusy(false); }
  }}><label>Temporary password<input name="currentPassword" type="password" required autoComplete="current-password" maxLength={128} /></label><label>New password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /><small>Use uppercase, lowercase, a number and a symbol.</small></label><label>Confirm new password<input name="confirmPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /></label>{error && <p className="error-message" role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <ShieldCheck size={17} />}Update password</button><button type="button" className="text-button" disabled={busy} onClick={async () => { setBusy(true); try { await api.logout(); onLogout(); } catch (failure) { setError((failure as Error).message); setBusy(false); } }}>Sign out</button></form></div></main>;
}
export default function App() { return <BrowserRouter><Workspace /></BrowserRouter>; }
