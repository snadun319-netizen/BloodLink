import { DataTable } from './components';
import { useEffect, useState } from 'react';
import { Check, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { Badge, Empty, Modal, PageHeading, Pagination, SearchBox, formatDate } from './components';
import { Confirm } from './forms';
import { useDashboard } from './context';

interface Suspension {
  id: number; donor_id: number; full_name: string; donor_email: string; donor_status: string;
  donor_district: string; current_district: string; organization_name: string;
  requested_by_email: string; reason: string; approval_status: string; created_at: string;
  reviewed_by_email: string | null; reviewed_at: string | null; review_reason: string | null;
}
interface Queue { requests: Suspension[]; total: number; page: number }

export function DonorSuspensionsPage() {
  const { api, data, busy, mutate } = useDashboard();
  const [tab, setTab] = useState('Pending'), [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [page, setPage] = useState(1), [revision, setRevision] = useState(0);
  const [queue, setQueue] = useState<Queue | null>(null), [error, setError] = useState('');
  const [selected, setSelected] = useState<Suspension | null>(null), [decision, setDecision] = useState('');
  useEffect(() => {
    if (search.trim() === query) return;
    const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search, query]);
  useEffect(() => {
    let live = true; setQueue(null); setError('');
    const params = new URLSearchParams({ approvalStatus: tab, search: query, page: String(page) });
    api.request<Queue>(`/admin/donor-suspensions?${params}`).then(result => {
      if (live) { setQueue(result); if (result.page !== page) setPage(result.page); }
    }).catch(failure => { if (live) setError((failure as Error).message); });
    return () => { live = false; };
  }, [api, data, tab, query, page, revision]);
  return <><PageHeading eyebrow="DONOR ACCOUNT REVIEW" title="Donor suspension approvals" description="Review suspension requests submitted by blood bank admins."><button className="button secondary" disabled={busy} onClick={() => setRevision(n => n + 1)}><RefreshCw size={16} />Refresh queue</button></PageHeading>
    <section className="card"><div className="tabs directory-tabs" role="group" aria-label="Filter donor suspension approval status">{['Pending', 'Approved', 'Rejected', 'All'].map(value => <button key={value} className={tab === value ? 'tab-active' : ''} onClick={() => { setTab(value); setPage(1); }}>{value}</button>)}</div>
      <div className="table-toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search by donor, bank, district or donor ID" /><span className="muted">{error ? 'Unable to load requests' : queue ? `${queue.total} requests` : 'Loading…'}</span></div>
      {error ? <div className="error-message" role="alert">{error}<button className="text-button" onClick={() => setRevision(n => n + 1)}>Retry</button></div> : !queue ? <div className="workspace-empty" role="status"><LoaderCircle className="spin" size={26} /><p>Loading suspension requests…</p></div> : <>
        <div className="table-scroll"><DataTable><thead><tr><th>Donor</th><th>Blood bank / district</th><th>Reason</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead><tbody>{queue.requests.map(request => <tr key={request.id}>
          <td><strong>{request.full_name || `Donor #${request.donor_id}`}</strong><small>#{request.donor_id} · {request.donor_email}</small></td>
          <td><strong>{request.organization_name}</strong><small>{request.donor_district}</small></td>
          <td><span className="suspension-reason">{request.reason}</span></td>
          <td>{formatDate(request.created_at, true)}</td><td><Badge status={request.approval_status} /></td>
          <td><button className="text-button" onClick={() => setSelected(request)}>Review suspension</button></td>
        </tr>)}</tbody></DataTable>{!queue.requests.length && <Empty title="No suspension requests">No requests match this queue.</Empty>}</div>
        <Pagination page={queue.page} total={queue.total} size={20} onChange={setPage} />
      </>}
    </section>
    {selected && <Modal title={`Suspension request #${selected.id}`} subtitle={`${selected.full_name || 'Donor'} · #${selected.donor_id}`} onClose={() => { if (!busy) setSelected(null); }}><div className="modal-body form-stack">
      <Badge status={selected.approval_status} /><div className="detail-grid"><div><span>Blood bank</span><strong>{selected.organization_name}</strong></div><div><span>Registered district</span><strong>{selected.current_district || 'Not set'}</strong></div><div className="field-full"><span>Submitted by</span><strong>{selected.requested_by_email || 'Account unavailable'}</strong></div><div className="field-full"><span>Suspension reason</span><p className="private-message">{selected.reason}</p></div></div>
      {selected.reviewed_at && <p>Reviewed {formatDate(selected.reviewed_at, true)} by {selected.reviewed_by_email || 'Super admin'}</p>}
      {selected.review_reason && <p className="private-message">{selected.review_reason}</p>}
    </div><div className="modal-footer"><button className="button secondary" disabled={busy} onClick={() => setSelected(null)}>Close</button>{selected.approval_status === 'Pending' && <><button className="button secondary critical-text" disabled={busy} onClick={() => setDecision('Rejected')}><X size={16} />Reject suspension</button><button className="button primary" disabled={busy || selected.donor_status !== 'active'} onClick={() => setDecision('Approved')}><Check size={16} />Approve suspension</button></>}</div></Modal>}
    {selected && decision && <Confirm title={decision === 'Approved' ? 'Approve donor suspension?' : 'Reject suspension request?'} description={decision === 'Approved' ? `This suspends ${selected.full_name || `donor #${selected.donor_id}`} across BloodLink and ends their active sessions.` : 'The donor will stay active. Give the blood bank a reason for rejection.'} label={decision === 'Approved' ? 'Suspend donor' : 'Reject request'} danger={decision === 'Approved'} reason={decision === 'Rejected'} onClose={() => setDecision('')} onConfirm={async reason => {
      await mutate(`/admin/donor-suspensions/${selected.id}/review`, { decision, ...(reason && { reason }) }, decision === 'Approved' ? 'Donor suspension approved.' : 'Suspension request rejected.');
      setSelected(null); setDecision(''); setRevision(n => n + 1);
    }} />}
  </>;
}
