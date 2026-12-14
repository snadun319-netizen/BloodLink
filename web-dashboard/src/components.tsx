import { useEffect, useLayoutEffect, useRef, useId, useState } from 'react';
import type { ReactNode } from 'react';
import { X, Search, Building2, ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Organization } from './types';
import { bankCode, bankStatus } from './types';
import { useDashboard } from './context';

export function Brand({ subtitle = 'Network administration' }: { subtitle?: string }) { return <div className="brand"><img className="brand-icon" src="/logo.png" alt="BloodLink logo" width={36} height={45} /><div><strong>Blood<span>Link</span></strong><small>{subtitle}</small></div></div>; }
export function Badge({ status, children }: { status: string; children?: ReactNode }) { return <span className={`badge badge-${status.toLowerCase()}`}><i />{children || status.charAt(0).toUpperCase() + status.slice(1)}</span>; }
export function PageHeading({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children?: ReactNode }) { return <div className="page-heading"><div><span className="sr-only">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div><div className="heading-actions">{children}</div></div>; }
export function SearchBox({ value, onChange, placeholder = 'Search…', label = placeholder, maxLength }: {
  value: string; onChange: (value: string) => void; placeholder?: string; label?: string; maxLength?: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  return <div className="search-box">
    <Search size={16} aria-hidden="true" />
    <input ref={input} aria-label={label} placeholder={placeholder} value={value} maxLength={maxLength} onChange={event => onChange(event.target.value)} />
    {value && <button type="button" aria-label="Clear search" onClick={() => { onChange(''); input.current?.focus(); }}><X size={14} aria-hidden="true" /></button>}
  </div>;
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) { return <div className="empty"><Building2 size={30} /><h3>{title}</h3><p>{children || 'Records will appear here when they are available.'}</p></div>; }
export function Modal({ title, subtitle, children, onClose, wide = false }: { title: string; subtitle?: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { const dialog = ref.current!; dialog.showModal(); return () => dialog.close(); }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'modal-wide' : ''}`} onCancel={event => { event.preventDefault(); onClose(); }} aria-labelledby={titleId}>
    <div className="modal-heading"><div><h2 id={titleId}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button></div>{children}
  </dialog>;
}
export function Pagination({ page, total, size, onChange }: { page: number; total: number; size: number; onChange: (page: number) => void }) {
  const max = Math.max(1, Math.ceil(total / size));
  return <div className="table-footer"><span>{total ? `Showing ${(page - 1) * size + 1}–${Math.min(page * size, total)} of ${total}` : '0 records'}</span><div><button className="icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={16} /></button><span className="page-number">{page} / {max}</span><button className="icon-button" aria-label="Next page" disabled={page >= max} onClick={() => onChange(page + 1)}><ChevronRight size={16} /></button></div></div>;
}
export function BankIdentity({ bank }: { bank: Organization }) { return <div className="bank-identity"><span className="institution-icon"><Building2 size={18} /></span><div><strong>{bank.name}</strong><small>{bankCode(bank)} · {bank.type === 'bloodbank' ? 'Blood bank' : 'Hospital'}</small></div></div>; }
export function BankTable({ banks, onSelect, compact = false }: { banks: Organization[]; onSelect: (bank: Organization) => void; compact?: boolean }) {
  if (!banks.length) return <Empty title="No blood banks found">Try another search or add a blood bank to the network.</Empty>;
  return <div className="table-scroll"><DataTable><thead><tr><th>Blood bank</th><th>District</th><th>Status</th>{!compact && <><th>Stock</th><th>Staff</th></>}<th><span className="sr-only">Action</span></th></tr></thead><tbody>{banks.map(bank => <tr key={bank.id}>
    <td><button className="identity-button" onClick={() => onSelect(bank)}><BankIdentity bank={bank} /></button></td><td>{bank.district || 'Not provided'}</td><td><Badge status={bankStatus(bank)} /></td>{!compact && <><td><strong className="numeric">{bank.total_units.toLocaleString()}</strong> <span className="muted">units</span>{bank.critical_groups > 0 && <small className="critical-text">{bank.critical_groups} critical {bank.critical_groups === 1 ? 'group' : 'groups'}</small>}</td><td>{bank.staff_count}</td></>}<td><button className="icon-button row-arrow" aria-label={`View ${bank.name}`} onClick={() => onSelect(bank)}><ArrowUpRight size={18} /></button></td>
  </tr>)}</tbody></DataTable></div>;
}
export function CardHeading({ title, subtitle, link, to }: { title: string; subtitle?: string; link?: string; to?: string }) { return <div className="card-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{link && to && <Link className="text-link" to={to}>{link}<ArrowUpRight size={14} /></Link>}</div>; }
export function formatDate(value: string, withTime = false) { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } as const : {}) }).format(new Date(value)); }
export function Evidence({ url }: { url: string | null }) {
  const { api } = useDashboard();
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (url?.startsWith('/api/documents/')) return <><button className="text-button" disabled={busy} onClick={async () => {
    setBusy(true); setError('');
    try {
      const blob = await api.downloadDocument(url), objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = objectUrl;
      link.download = `verification-document.${blob.type === 'application/pdf' ? 'pdf' : blob.type === 'image/png' ? 'png' : 'jpg'}`;
      link.click(); setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Download failed'); }
    finally { setBusy(false); }
  }}>{busy ? 'Downloading…' : 'Download evidence'}</button>{error && <small role="alert">{error}</small>}</>;
  return url?.startsWith('https://') ? <a className="text-link" href={url} target="_blank" rel="noopener noreferrer">View submitted evidence<ArrowUpRight size={14} /></a> : <span className="muted break-word">{url ? `Document reference: ${url}` : 'No evidence document provided'}</span>;
}

/** Keep real table semantics and provide visible field labels on narrow screens. */
export function DataTable({ children }: { children: ReactNode }) {
  const table = useRef<HTMLTableElement>(null);
  useLayoutEffect(() => {
    if (!table.current) return;
    const headings = Array.from(table.current.querySelectorAll('thead th')).map(cell => cell.textContent?.trim() || 'Action');
    table.current.querySelectorAll('tbody tr').forEach(row => {
      Array.from(row.querySelectorAll<HTMLTableCellElement>(':scope > td')).forEach((cell, index) => {
        if (!cell.hasAttribute('data-label') && cell.colSpan === 1) cell.dataset.label = headings[index] || '';
      });
    });
  }, [children]);
  return <table ref={table} className="data-table">{children}</table>;
}

/** Keyboard focus and scrolling follow the mobile navigation drawer. */
export function WorkspaceSidebar({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const aside = useRef<HTMLElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    aside.current?.querySelector<HTMLElement>('.nav-active')?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab') return;
      const controls = Array.from(aside.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)') || []);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    const media = window.matchMedia('(min-width: 901px)');
    const resize = () => { if (media.matches) close.current(); };
    media.addEventListener('change', resize);
    document.addEventListener('keydown', keydown);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', keydown);
      media.removeEventListener('change', resize);
      previous?.focus();
    };
  }, [open]);
  return <>{open && <button className="nav-backdrop" aria-label="Close navigation" onClick={onClose} />}
    <aside ref={aside} className={`sidebar ${open ? 'sidebar-open' : ''}`} role={open ? 'dialog' : undefined} aria-modal={open || undefined} aria-label={open ? 'Workspace navigation' : undefined}>
      {children}
      <button className="drawer-close icon-button" aria-label="Close menu" onClick={onClose}><X size={20} /></button>
    </aside>
  </>;
}
