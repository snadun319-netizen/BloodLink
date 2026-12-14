import { DataTable } from '../components';
import { useEffect, useState } from 'react';
import { LoaderCircle, Mail, Search, ShieldCheck, Users } from 'lucide-react';
import { Badge, Modal, PageHeading, Pagination, SearchBox, formatDate } from '../components';
import { GROUPS } from '../types';
import { useBank } from './context';
import { HealthAlertsPage, SendAlertForm } from './pages';
import { useSearchParams } from 'react-router-dom';
import { DonorLookup, DonorVisitDetails } from './DonorVisitDetails';

interface Donor {
  id: number; full_name: string; email: string; phone: string | null;
  blood_group: string; district: string | null; status: string;
  donation_count: number; last_donation: string | null; can_send_alert: boolean;
  can_request_suspension: boolean; suspension_pending: boolean;
  suspension_status: string | null; suspension_review_reason: string | null;
}
interface Directory { donors: Donor[]; total: number; page: number; can_manage: boolean }

function SuspensionRequest({ donor, onClose }: { donor: Donor; onClose: () => void }) {
  const { mutate, busy } = useBank();
  const [error, setError] = useState('');
  return <Modal title="Request donor suspension?" subtitle={`${donor.full_name} · ${donor.email}`} onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={async event => {
      event.preventDefault(); setError('');
      const reason = new FormData(event.currentTarget).get('reason');
      try {
        await mutate(`/institution/donors/${donor.id}/suspension-requests`, { reason }, 'Suspension request submitted for super admin approval.');
        onClose();
      } catch (failure) { setError((failure as Error).message); }
    }}><div className="modal-body form-stack">
      <p>The donor stays active until the super admin approves this request.</p>
      <label>Reason<textarea name="reason" required maxLength={500} rows={3} /></label>
      {error && <p className="error-message" role="alert">{error}</p>}
    </div><div className="modal-footer"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy && <LoaderCircle size={16} className="spin" />}Submit suspension request</button></div></form>
  </Modal>;
}

export function DonorsPage() {
  const { api, busy, revision, data } = useBank();
  const [params,setParams]=useSearchParams();
  const rawDonor=params.get('donor')||'';
  const detailId=/^[1-9]\d{0,9}$/.test(rawDonor)&&Number(rawDonor)<=2147483647?Number(rawDonor):null;
  const [view, setView] = useState('donors');
  const [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [group, setGroup] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(1);
  const [directory, setDirectory] = useState<Directory | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const [alert, setAlert] = useState<Donor | null>(null), [selected, setSelected] = useState<Donor | null>(null);
  function updateSearch(value: string) {
    setSearch(value);
    if (!value.trim()) {
      setQuery('');
      setPage(1);
    }
  }
  useEffect(() => {
    if (search.trim() === query) return;
    const timer = setTimeout(() => { setQuery(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [search, query]);
  useEffect(() => {
    if (view !== 'donors') return;
    let live = true; setDirectory(null); setError('');
    const params = new URLSearchParams({ page: String(page), search: query, bloodGroup: group, status });
    api.request<Directory>(`/institution/donors?${params}`).then(result => {
      if (live) { setDirectory(result); if (result.page !== page) setPage(result.page); }
    }).catch(failure => { if (live) setError((failure as Error).message); });
    return () => { live = false; };
  }, [api, revision, query, group, status, page, retry, view]);
  return <div className="bank-subpage donors-workspace">
    <PageHeading eyebrow="DONOR MANAGEMENT" title="Donors" description={data.institution.type==='bloodbank' ? `Donors in ${data.institution.district || 'your district'}. Find an arriving donor by their exact ID or NIC.` : 'Donors who have donated here. Find an accepted donor by their exact ID or NIC.'} />
    <div className="workspace-filter-pills donor-view-tabs" role="group" aria-label="Donor views">
      <button className={view === 'donors' ? 'is-selected' : ''} aria-pressed={view === 'donors'} onClick={() => setView('donors')}><Users size={15} />Donor directory</button>
      <button className={view === 'alerts' ? 'is-selected' : ''} aria-pressed={view === 'alerts'} onClick={() => setView('alerts')}><Mail size={15} />Sent health alerts</button>
    </div>
    {view === 'donors' && <DonorLookup onFound={id=>setParams({donor:String(id)})}/>}
    {view === 'alerts' ? <HealthAlertsPage embedded /> : <section className="card workspace-records">
      <div className="workspace-section-heading"><h2>Donor directory</h2><span className="workspace-heading-tag"><Users size={14} />{directory ? `${directory.total} donors` : 'Donors'}</span></div>
      <div className="table-toolbar donor-controls"><SearchBox value={search} onChange={updateSearch} placeholder="Name, email, phone or ID" label="Search by donor name, email, phone or ID" maxLength={255} />
        <select aria-label="Filter donors by blood group" value={group} onChange={event => { setGroup(event.target.value); setPage(1); }}><option value="">All blood groups</option>{GROUPS.map(value => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filter donors by status" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
      </div>
      {error ? <div className="workspace-empty"><p className="error-message" role="alert">{error}</p><button className="button secondary" onClick={() => setRetry(n => n + 1)}>Retry donors</button></div> : !directory ? <div className="workspace-empty" role="status"><LoaderCircle size={28} className="spin" /><p>Loading donors…</p></div> : <>
        <div className="table-scroll"><DataTable><thead><tr><th>Donor</th><th>Blood group</th><th>Contact</th><th>Donations</th><th>Status</th><th>Actions</th></tr></thead><tbody>{directory.donors.map(donor => <tr key={donor.id}>
          <td><strong>{donor.full_name}</strong><small>#{donor.id}{donor.district ? ` · ${donor.district}` : ''}</small></td>
          <td data-label="Blood group"><span className="blood-group-label">{donor.blood_group}</span></td>
          <td data-label="Contact"><strong>{donor.phone || 'No phone'}</strong><small>{donor.email}</small></td>
          <td data-label="Donations"><strong>{donor.donation_count}</strong><small>{donor.last_donation ? formatDate(donor.last_donation) : 'No recorded donations'}</small></td>
          <td data-label="Status"><Badge status={donor.status} />{donor.suspension_pending ? <small>Suspension awaiting approval</small> : donor.suspension_status === 'Rejected' ? <small>Suspension rejected: {donor.suspension_review_reason}</small> : null}</td>
          <td><div className="donor-actions"><button className="workspace-row-action" onClick={()=>setParams({donor:String(donor.id)})}>View donor / record visit</button><button className="workspace-row-action" disabled={busy || !donor.can_send_alert} onClick={() => setAlert(donor)}><Mail size={14} />Send health alert</button>
            {donor.can_request_suspension && <button className="workspace-row-action action-suspend" disabled={busy} onClick={() => setSelected(donor)}><ShieldCheck size={14} />Request suspension</button>}</div></td>
        </tr>)}</tbody></DataTable></div>
        {!directory.donors.length && <div className="workspace-empty"><Search size={28} /><h3>No donors found</h3><p>No donors match the current filters.</p></div>}
        <Pagination page={directory.page} total={directory.total} size={20} onChange={setPage} />
      </>}
    </section>}
    {alert && <SendAlertForm donors={[alert]} selectedId={alert.id} onClose={() => setAlert(null)} />}
    {selected && <SuspensionRequest donor={selected} onClose={() => setSelected(null)} />}
    {detailId && <DonorVisitDetails key={detailId} id={detailId} onClose={()=>setParams({})}/>}
  </div>;
}
