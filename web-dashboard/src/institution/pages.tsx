import { DataTable } from '../components';
import { Fragment, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Activity, ArrowRight, Check, ChevronRight, ClipboardCheck, Clock3, Droplet, Edit3, Eye, Info, KeyRound, LoaderCircle, LockKeyhole, Mail, Plus, Radio, Send, ShieldCheck, SlidersHorizontal, TriangleAlert, UserCheck, UserPlus, Users } from 'lucide-react';
import { Badge, CardHeading, Modal, PageHeading, Pagination, SearchBox, formatDate } from '../components';
import type { BloodRequest, HealthAlert, Staff, Stock } from '../types';
import { GROUPS, requestGroupsLabel } from '../types';
import { requestCode, requestState, useBank } from './context';
import './workspace-pages.css';
import { visitLabels } from './visitLabels';

function WorkspaceMetric({ label, value, note, icon: Icon, tone = '' }: { label: string; value: string | number; note: string; icon: LucideIcon; tone?: string }) {
  return <div className={`workspace-metric ${tone}`}><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div><span className="workspace-metric-icon"><Icon size={20} /></span></div>;
}
function memberInitials(value: string) { return value.split(/\s+|@|[._-]/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase(); }

function FormError({ error }: { error: string }) { return error ? <div className="error-message" role="alert">{error}</div> : null; }

export function RequestForm({ onDone, compact = false }: { onDone?: () => void; compact?: boolean }) {
  const { busy, mutate } = useBank();
  const [groups, setGroups] = useState<string[]>(['O-']), [units, setUnits] = useState(1), [priority, setPriority] = useState('Emergency');
  const [radius, setRadius] = useState(7), [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); const fields = new FormData(event.currentTarget);
    try {
      if (!groups.length) { setError('Select at least one blood group.'); return; }
      await mutate('/requests', { bloodGroups: groups, requiredUnits: units, priority, radiusKm: radius, outreachTarget:Number(fields.get('outreachTarget')),responseHours:Number(fields.get('responseHours')),reason: String(fields.get('reason')), ...(fields.get('department') && { department: String(fields.get('department')) }) }, 'Request submitted for super admin approval.');
      onDone?.();
    } catch (failure) { setError((failure as Error).message); }
  }
  return <form className={`request-form ${compact ? 'request-form-compact' : ''}`} onSubmit={submit}>
    <div className="priority-picker" role="group" aria-label="Request priority">{['Emergency', 'Urgent', 'Normal'].map(value => <button type="button" key={value} className={priority === value ? 'selected' : ''} aria-pressed={priority === value} onClick={() => setPriority(value)}>{value === 'Emergency' ? <Activity size={15} /> : <Clock3 size={15} />}{value}</button>)}</div>
    <div className="form-grid"><fieldset className="request-groups field-full"><legend>Blood groups needed</legend><div className="request-group-shortcuts"><button type="button" aria-pressed={groups.length === GROUPS.length} onClick={() => setGroups([...GROUPS])}>All groups</button><button type="button" aria-pressed={groups.length === 2 && groups.includes('O+') && groups.includes('O-')} onClick={() => setGroups(['O+', 'O-'])}>O groups (O+, O−)</button><button type="button" onClick={() => setGroups([])}>Clear</button></div><div className="request-group-options">{GROUPS.map(value => <label key={value} className={groups.includes(value) ? 'is-selected' : ''}><input type="checkbox" name="bloodGroups" value={value} checked={groups.includes(value)} onChange={event => setGroups(current => event.target.checked ? GROUPS.filter(group => group === value || current.includes(group)) : current.filter(group => group !== value))} />{value}</label>)}</div></fieldset><label className="field-full">Total units required<div className="units-stepper"><button type="button" aria-label="Decrease units" disabled={units <= 1} onClick={() => setUnits(n => n - 1)}>−</button><input name="requiredUnits" aria-label="Units required" type="number" min={1} max={1000} required value={units || ''} onChange={event => setUnits(Number(event.target.value))} /><button type="button" aria-label="Increase units" disabled={units >= 1000} onClick={() => setUnits(n => n + 1)}>+</button></div><small className="muted">One total across all selected groups.</small></label>
      <label className="field-full">Reason for request<textarea name="reason" required maxLength={1000} rows={compact ? 2 : 3} placeholder="e.g. Emergency surgery — no patient identifiers" /></label>
      <label>Department<input name="department" maxLength={150} placeholder="e.g. Trauma unit" /></label><label>Matching radius (km)<input name="radiusKm" type="number" required min={0.1} max={500} step={0.1} value={radius || ''} onChange={event => setRadius(Number(event.target.value))} /></label>
      <label>Volunteers to contact<input name="outreachTarget" type="number" required min={1} max={10000} defaultValue={10} /></label><label>Response window (hours)<input name="responseHours" type="number" required min={1} max={168} defaultValue={24} /></label>
    </div>
    <FormError error={error} /><button className="button primary full-width" disabled={busy} type="submit">{busy ? <LoaderCircle size={17} className="spin" /> : <Send size={17} />}Submit for approval</button>
  </form>;
}

export function BankOverview() {
  const { data } = useBank(), { institution, stocks, requests } = data;
  const active = requests.filter(r => requestState(r) === 'Active'), pending = requests.filter(r => requestState(r) === 'Pending');
  return <><PageHeading eyebrow="YOUR INSTITUTION, AT A GLANCE" title={institution.type === 'hospital' ? 'Hospital dashboard' : 'Blood bank dashboard'} description={`${institution.name}${institution.district ? ` · ${institution.district}` : ''}`}><span className="bank-live-chip"><span className="pulse-dot" />Inventory connected</span></PageHeading>
    <div className="bank-metrics"><Link to="/bank/stock" className="bank-metric"><span>Total blood units</span><strong>{stocks.reduce((sum, stock) => sum + stock.available_units, 0).toLocaleString()}</strong><p>Across all blood groups</p></Link><Link to="/bank/stock?status=Critical" className="bank-metric metric-critical"><span>Critical stock</span><strong>{stocks.filter(stock => stock.status === 'Critical').length}</strong><p>Groups needing attention</p></Link><Link to="/bank/stock?status=Low" className="bank-metric"><span>Low stock</span><strong>{stocks.filter(stock => stock.status === 'Low').length}</strong><p>Groups running low</p></Link><Link to="/bank/requests" className="bank-metric"><span>Active requests</span><strong>{institution.active_requests}</strong><p>{institution.pending_requests} awaiting approval</p></Link></div>
    <div className="bank-overview-grid"><div className="bank-overview-main"><section className="card bank-stock-overview"><CardHeading title="Blood stock overview" subtitle="Your institution’s reported inventory" link="Manage stock" to="/bank/stock" /><div className="bank-group-grid">{GROUPS.map(group => { const stock = stocks.find(s => s.blood_group === group); return stock && <Link to="/bank/stock" key={group} className={`bank-group group-${stock.status.toLowerCase()}`}><span>{group}</span><strong>{stock.available_units.toLocaleString()}</strong><Badge status={stock.status} /></Link>; })}</div><div className="bank-card-footnote"><Droplet size={14} />8 blood groups · Available units at your bank</div></section>
      <section className="card bank-active-requests"><div className="card-heading"><h2><ClipboardCheck size={18} />Active blood requests</h2><span className="count-chip">{active.length} active</span></div>{active.length ? <div className="bank-request-list">{active.slice(0, 4).map(r => <Link key={r.id} to={`/bank/requests?request=${r.id}`}><i className={r.priority === 'Emergency' ? 'request-dot emergency' : 'request-dot'} /><div><strong>{requestGroupsLabel(r)} · {r.required_units} {r.required_units === 1 ? 'unit' : 'units'}</strong><small>{r.reason || r.department || requestCode(r.id)}</small></div><Badge status={r.priority} /></Link>)}</div> : <div className="bank-empty-inline"><ClipboardCheck size={26} /><h3>No active requests</h3><p>Approved blood requests will appear here.</p></div>}{pending.length > 0 && <Link to="/bank/requests?tab=Pending" className="bank-pending-note"><Clock3 size={15} />{pending.length} awaiting super admin approval<ArrowRight size={14} /></Link>}<Link to="/bank/requests" className="button secondary full-width">Manage blood requests<ArrowRight size={15} /></Link></section>
    </div><section className="card request-creator"><div className="creator-heading"><span className="creator-icon"><Droplet size={20} /></span><div><h2>Blood request creator</h2><p>Reach eligible donors near your bank</p></div></div><RequestForm compact /></section></div>
  </>;
}

function StockEditor({ stock, onClose }: { stock: Stock; onClose: () => void }) {
  const { busy, mutate } = useBank(); const [error, setError] = useState('');
  return <Modal title={`Update ${stock.blood_group} stock`} subtitle="Enter the current number of available units at your institution." onClose={() => { if (!busy) onClose(); }}><form onSubmit={async event => {
    event.preventDefault(); const fields = new FormData(event.currentTarget); setError('');
    try { await mutate(`/stocks/${encodeURIComponent(stock.blood_group)}`, { availableUnits: Number(fields.get('availableUnits')), expectedUpdatedAt: stock.updated_at }, `${stock.blood_group} stock updated.`, 'PUT'); onClose(); } catch (failure) { setError((failure as Error).message); }
  }}><div className="modal-body form-stack"><label>Available units<input name="availableUnits" type="number" required min={0} max={100000} step={1} defaultValue={stock.available_units} autoFocus /></label><p className="muted">Current record: {stock.updated_at ? formatDate(stock.updated_at, true) : 'No inventory submitted yet'}. If another team member changes this stock, close this form, refresh, and try again.</p><FormError error={error} /></div><div className="modal-footer"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}Save stock</button></div></form></Modal>;
}

export function StockPage() {
  const { data } = useBank(); const [params, setParams] = useSearchParams();
  const filter = ['Normal', 'Low', 'Critical'].includes(params.get('status') || '') ? params.get('status')! : 'All';
  const [selected, setSelected] = useState<Stock | null>(null), [search, setSearch] = useState(''), [sort, setSort] = useState('group');
  const stocks = GROUPS.map(group => data.stocks.find(s => s.blood_group === group)!).filter(Boolean);
  const visible = stocks.filter(s => (filter === 'All' || s.status === filter) && s.blood_group.toLowerCase().includes(search.trim().toLowerCase()));
  if (sort === 'attention') visible.sort((a, b) => a.available_units - b.available_units);
  const critical = stocks.filter(s => s.status === 'Critical').length, low = stocks.filter(s => s.status === 'Low').length;
  return <div className="bank-subpage stock-workspace"><PageHeading eyebrow="INVENTORY CONTROL" title="Blood stock management" description="A clear view of every blood group. Keep your available units up to date."><span className="workspace-heading-tag"><Droplet size={15} />{stocks.length} blood groups</span></PageHeading>
    <div className="workspace-metrics">
      <WorkspaceMetric label="Available inventory" value={stocks.reduce((sum, s) => sum + s.available_units, 0).toLocaleString()} note="Total units across all groups" icon={Droplet} />
      <WorkspaceMetric label="Critical groups" value={critical} note="0–2 units · replenish first" icon={TriangleAlert} tone="metric-red" />
      <WorkspaceMetric label="Low stock groups" value={low} note="3–9 units · plan ahead" icon={Activity} tone="metric-amber" />
      <WorkspaceMetric label="Normal groups" value={stocks.filter(s => s.status === 'Normal').length} note="10+ units available" icon={ShieldCheck} tone="metric-green" />
    </div>
    <section className="workspace-inventory"><div className="workspace-section-heading"><div><h2>Inventory by blood group</h2><p>Update each group after collections and stock changes.</p></div><span className="workspace-legend"><i className="legend-red" />Critical<i className="legend-amber" />Low<i className="legend-green" />Normal</span></div>
      <div className="workspace-controls"><div className="workspace-filter-pills" role="group" aria-label="Stock status">{['All', 'Critical', 'Low', 'Normal'].map(status => <button key={status} aria-pressed={filter === status} className={filter === status ? 'is-selected' : ''} onClick={() => setParams(status === 'All' ? {} : { status })}>{status === 'All' ? 'All groups' : status}<span>{status === 'All' ? stocks.length : stocks.filter(s => s.status === status).length}</span></button>)}</div><div className="workspace-control-fields"><SearchBox value={search} onChange={setSearch} placeholder="Find blood group" /><label className="workspace-sort"><SlidersHorizontal size={15} /><select aria-label="Sort blood stock" value={sort} onChange={e => setSort(e.target.value)}><option value="group">Blood group</option><option value="attention">Lowest stock first</option></select></label></div></div>
      <div className="bank-stock-cards">{visible.map(stock => <article key={stock.blood_group} className={`card bank-stock-card stock-${stock.status.toLowerCase()} ${stock.status === 'Critical' ? 'is-critical' : ''}`}><div className="stock-card-title"><span className="stock-group-icon"><Droplet size={17} /></span><Badge status={stock.status} /></div><div className="stock-group-heading"><h2>{stock.blood_group}</h2><span>{stock.blood_group.endsWith('+') ? 'Rh positive' : 'Rh negative'}</span></div><div className="stock-unit-count">{stock.available_units.toLocaleString()}<small>available units</small></div><div className="bank-stock-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, stock.available_units / 10 * 100)}%` }} /></div><div className="stock-scale-label"><span>{stock.status === 'Critical' ? 'Replenish first' : stock.status === 'Low' ? 'Below normal level' : 'Normal level reached'}</span><span>10+ units</span></div><small className="stock-updated"><Clock3 size={12} />{stock.updated_at ? formatDate(stock.updated_at, true) : 'No stock reported yet'}</small><button className="button secondary full-width" onClick={() => setSelected(stock)} aria-label={`Update ${stock.blood_group} stock`}><Edit3 size={14} />Update stock<ArrowRight size={14} /></button></article>)}</div>
      {!visible.length && <div className="card workspace-empty"><Droplet size={30} /><h3>No blood groups match</h3><p>Try another group or clear the status filter.</p><button className="button secondary" onClick={() => { setParams({}); setSearch(''); }}>Clear filters</button></div>}
    </section>
    {selected && <StockEditor stock={selected} onClose={() => setSelected(null)} />}
  </div>;
}

interface ResponseRecord { visit_status: string | null; visit_id: number | null; donor_id: number; response_status: string; responded_at: string | null; closed_at: string | null; full_name: string | null; phone: string | null }
interface Coverage { outreachTarget:number|null;isSimulated:boolean;asOf:string;freshnessDays:number;bands:{radiusKm:number;candidates:number;staleProfiles:number;gap:number|null}[];responses:{notified:number;accepted:number;declined:number;unanswered:number};note:string }
interface RequestDetails { request: BloodRequest; responses: ResponseRecord[]; messages: { id: number; donor_id: number; message: string; created_at: string }[];coverage?:Coverage }
function RequestDetailsModal({ id, onClose }: { id: number; onClose: () => void }) {
  const { api, revision, busy, mutate } = useBank();
  const [details, setDetails] = useState<RequestDetails | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const [confirm, setConfirm] = useState<'cancel' | number | null>(null);
  useEffect(()=>{
    if(typeof confirm==='number') document.getElementById(`attendance-confirmation-${confirm}`)?.scrollIntoView({block:'nearest',behavior:'smooth'});
  },[confirm]);
  useEffect(() => { let active = true; api.request<RequestDetails>(`/requests/${id}`).then(result => { if (active) { setDetails(result); setError(''); } }).catch(failure => { if (active) setError(failure.message); }); return () => { active = false; }; }, [api, id, revision, retry]);
  const request = details?.request, live = request && requestState(request) === 'Active';
  async function action(path: string, body: unknown, message: string, method = 'POST') {
    setError(''); try { await mutate(path, body, message, method); setConfirm(null); setRetry(n => n + 1); } catch (failure) { setError((failure as Error).message); }
  }
  return <Modal wide title={requestCode(id)} subtitle="Your institution’s blood request and donor responses" onClose={() => { if (!busy) onClose(); }}><div className="modal-body form-stack"><FormError error={error} />{error && <button className="text-button" onClick={() => setRetry(n => n + 1)}>Retry details</button>}{!details && !error && <LoaderCircle size={24} className="spin" />}{details && request && <><div className="request-detail-top"><div><strong className="request-detail-group">{requestGroupsLabel(request)}</strong><span>{request.required_units} units requested</span></div><Badge status={requestState(request)} /><Badge status={request.priority} /></div><div className="detail-grid"><div><span>Submitted</span><strong>{formatDate(request.created_at, true)}</strong></div><div><span>Matching radius</span><strong>{request.radius_km} km</strong></div><div><span>Department</span><strong>{request.department || 'Not specified'}</strong></div><div><span>Review</span><strong>{request.reviewed_at ? formatDate(request.reviewed_at, true) : 'Awaiting super admin'}</strong></div><div className="field-full"><span>Reason</span><strong>{request.reason || 'Not provided'}</strong></div></div>
      {request.is_simulated && <div className="info-banner"><Info size={18} /><p>Synthetic demo request. Donors, responses and inventory shown here are test data.</p></div>}
      {requestState(request) === 'Pending' && <div className="info-banner"><Clock3 size={18} /><p>Submitted for super admin approval. Donors cannot see this request yet.</p></div>}{request.review_reason && <div className="error-message"><Info size={18} /><span>Review reason: {request.review_reason}</span></div>}
      {details.coverage && <section className="request-coverage"><h3>Volunteer coverage {details.coverage.isSimulated && <span className="count-chip">Simulated data</span>}</h3><p className="muted">Target: {details.coverage.outreachTarget ?? 'Not specified'} volunteers · Updated {formatDate(details.coverage.asOf,true)}</p><div className="table-scroll"><DataTable><thead><tr><th>Within radius</th><th>Potential volunteers</th><th>Outreach gap</th></tr></thead><tbody>{details.coverage.bands.map(b=><tr key={b.radiusKm}><td>{b.radiusKm} km</td><td>{b.candidates}</td><td>{b.gap ?? 'Target needed'}</td></tr>)}</tbody></DataTable></div>{details.coverage.bands.every(b=>b.candidates===0) && <p role="status">Insufficient verified data for current outreach. Check consent, availability, location and the response window.</p>}{details.coverage.bands.some(b=>b.staleProfiles>0) && <p className="muted">Stale or missing availability updates are excluded. Availability must be renewed within {details.coverage.freshnessDays} days.</p>}<p className="muted">{details.coverage.responses.accepted} accepted · {details.coverage.responses.declined} declined · {details.coverage.responses.unanswered} unanswered</p><p className="muted">{details.coverage.note}</p></section>}
      <section className="request-responses">
        <h3>Donor responses <span className="count-chip">{details.responses.length}</span></h3>
        {details.responses.length ? <div className="table-scroll"><DataTable><thead><tr><th>Donor</th><th>Response</th><th>Contact</th><th>Action</th></tr></thead><tbody>
          {details.responses.map(response => <Fragment key={response.donor_id}>
            <tr className={confirm===response.donor_id?'attendance-selected-row':undefined}>
              <td><strong>{response.full_name || `Donor #${response.donor_id}`}</strong><small>Donor #{response.donor_id}</small></td>
              <td><span className={`visit-status visit-${response.visit_status||'pending'}`}>{response.visit_status ? visitLabels[response.visit_status] : response.closed_at ? 'Closed' : response.response_status==='accepted' ? 'Accepted / En route' : response.response_status}</span></td>
              <td>{response.phone ? <a className="text-link" href={`tel:${response.phone}`}>{response.phone}</a> : 'Not provided'}</td>
              <td><div className="donor-actions">
                {live && response.response_status==='accepted' && !response.closed_at && !response.visit_id && <button className="text-button" disabled={busy} aria-expanded={confirm===response.donor_id} aria-controls={`attendance-confirmation-${response.donor_id}`} onClick={()=>setConfirm(response.donor_id)}>Confirm attendance</button>}
                {response.response_status==='accepted' && <Link className="text-button" to={`/bank/donors?donor=${response.donor_id}`}>Open donor</Link>}
              </div></td>
            </tr>
            {confirm===response.donor_id && live && !response.closed_at && !response.visit_id && <tr className="attendance-confirmation-row"><td colSpan={4}>
              <div id={`attendance-confirmation-${response.donor_id}`} className="bank-confirm-panel" role="group" aria-label={`Confirm attendance for ${response.full_name || `Donor #${response.donor_id}`}`}>
                <strong>Confirm attendance for {response.full_name || `Donor #${response.donor_id}`}?</strong>
                <p>Donor #{response.donor_id} will be notified. Record arrival and collection separately in Donors.</p>
                <div className="inline-actions"><button className="button secondary" disabled={busy} onClick={()=>setConfirm(null)}>Go back</button><button className="button primary" disabled={busy} onClick={()=>void action(`/requests/${id}/attendance`,{donorId:response.donor_id},'Attendance confirmed. The donor has been notified.')}>
                  {busy?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}Confirm attendance
                </button></div>
              </div>
            </td></tr>}
          </Fragment>)}
        </tbody></DataTable></div> : <p className="muted">{live ? 'Donor responses will appear here as they arrive.' : 'No donor responses recorded.'}</p>}
      </section>
      {details.messages.length > 0 && <section className="request-messages"><h3>Coordinator messages</h3>{details.messages.map(message => <article key={message.id}><strong>Donor #{message.donor_id}<small>{formatDate(message.created_at, true)}</small></strong><p>{message.message}</p></article>)}</section>}
      {confirm==='cancel' && <div className="bank-confirm-panel" role="group" aria-label="Confirm request action"><strong>Cancel this blood request?</strong><p>This closes the request and any active donor missions.</p><div className="inline-actions"><button className="button secondary" disabled={busy} onClick={()=>setConfirm(null)}>Go back</button><button className="button primary" disabled={busy} onClick={()=>void action(`/requests/${id}/status`,{status:'Cancelled'},'Blood request cancelled.','PATCH')}>{busy?<LoaderCircle size={16} className="spin"/>:<Check size={16}/>}Cancel request</button></div></div>}
    </>}</div><div className="modal-footer"><button className="button secondary" disabled={busy} onClick={onClose}>Close</button>{request?.status === 'Active' && <button className="button secondary critical-text" disabled={busy} onClick={() => setConfirm('cancel')}>Cancel request</button>}{live && <button className="button primary" disabled={busy} onClick={() => void action(`/requests/${id}/dispatch`, {}, 'Request dispatched to newly matched donors.')}><Radio size={16} />Notify new matches</button>}</div></Modal>;
}

export function RequestsPage() {
  const { data } = useBank(); const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'Active', selected = Number(params.get('request')) || null;
  const [search, setSearch] = useState(''), [page, setPage] = useState(1), [create, setCreate] = useState(false);
  const requests = data.requests.filter(r => (tab === 'All' || requestState(r) === tab) && `${requestGroupsLabel(r)} ${r.reason} ${r.department} ${requestCode(r.id)}`.toLowerCase().includes(search.toLowerCase()));
  const current = Math.min(page, Math.max(1, Math.ceil(requests.length / 8))), active = data.requests.filter(r => requestState(r) === 'Active');
  const pending = data.requests.filter(r => requestState(r) === 'Pending').length;
  const openDetails = (id: number) => setParams({ tab, request: String(id) });
  return <div className="bank-subpage requests-workspace"><PageHeading eyebrow="DONOR COORDINATION" title="Blood requests" description="From the first request to the final collection. Coordinate every step here."><button className="button primary" onClick={() => setCreate(true)}><Plus size={17} />Create request</button></PageHeading>
    <div className="workspace-metrics">
      <WorkspaceMetric label="Active requests" value={active.length} note="Approved and open to donors" icon={Radio} tone="metric-red" />
      <WorkspaceMetric label="Awaiting approval" value={pending} note="In the super admin review queue" icon={Clock3} tone="metric-amber" />
      <WorkspaceMetric label="Accepted donors" value={active.reduce((sum, r) => sum + (r.accepted_donors || 0), 0)} note="Across your active requests" icon={UserCheck} />
      <WorkspaceMetric label="Units collected" value={data.requests.reduce((sum, r) => sum + (r.donated_units || 0), 0)} note="From the requests listed below" icon={Droplet} tone="metric-green" />
    </div>
    <div className="workspace-content-grid"><section className="card workspace-records"><div className="workspace-section-heading"><div><h2>Request register</h2><p>Track approvals, responses and collection progress.</p></div><span className="workspace-heading-tag">{data.requests.length} total</span></div>
      <div className="tabs bank-request-tabs" role="group" aria-label="Request status">{['Active', 'Pending', 'Fulfilled', 'Cancelled', 'Rejected', 'All'].map(value => <button key={value} aria-pressed={tab === value} className={tab === value ? 'tab-active' : ''} onClick={() => { setParams({ tab: value }); setPage(1); }}>{value === 'Pending' ? 'Awaiting approval' : value}<span>{data.requests.filter(r => value === 'All' || requestState(r) === value).length}</span></button>)}</div>
      <div className="table-toolbar"><SearchBox value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Search by group, reason or request ID" /><span className="workspace-result-count">{requests.length} {requests.length === 1 ? 'request' : 'requests'}</span></div>
      <div className="table-scroll"><DataTable><thead><tr><th>Request / purpose</th><th>Group</th><th>Collection</th><th>Priority</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>{requests.slice((current - 1) * 8, current * 8).map(r => <tr key={r.id}><td className="request-purpose"><button className="text-button request-code" onClick={() => openDetails(r.id)}>{requestCode(r.id)}</button><strong>{r.reason || r.department || 'Institution blood request'}</strong><small>{formatDate(r.created_at)}{r.department ? ` · ${r.department}` : ''}</small></td><td data-label="Blood group"><span className="workspace-blood-group">{requestGroupsLabel(r)}</span></td><td data-label="Collection"><div className="collection-progress"><span><strong>{r.donated_units || 0}</strong> / {r.required_units}<small>units</small></span><div aria-hidden="true"><i style={{ width: `${Math.min(100, (r.donated_units || 0) / r.required_units * 100)}%` }} /></div><small>{r.accepted_donors || 0} accepted donors</small></div></td><td data-label="Priority"><Badge status={r.priority} /></td><td data-label="Status"><Badge status={requestState(r)} /></td><td><button className="workspace-row-action" aria-label={`View ${requestCode(r.id)}`} onClick={() => openDetails(r.id)}>View<ChevronRight size={15} /></button></td></tr>)}</tbody></DataTable></div>
      {!requests.length && <div className="workspace-empty"><ClipboardCheck size={30} /><h3>{search ? 'No matching requests' : tab === 'Pending' ? 'No requests awaiting approval' : 'No requests to show'}</h3><p>{search ? 'Try a different blood group, reason or request ID.' : tab === 'Pending' ? 'Your submitted requests will appear here while they are reviewed.' : 'Create a blood request or choose another status.'}</p>{!search && <button className="button secondary" onClick={() => setCreate(true)}><Plus size={15} />Create request</button>}</div>}
      <Pagination page={current} total={requests.length} size={8} onChange={setPage} />
    </section></div>
    {create && <Modal title="Create blood request" subtitle={data.institution.name} onClose={() => setCreate(false)}><div className="modal-body"><RequestForm onDone={() => { setCreate(false); setParams({ tab: 'Pending' }); }} /></div></Modal>}{selected && <RequestDetailsModal key={selected} id={selected} onClose={() => setParams({ tab })} />}
  </div>;
}

interface Recipient { id: number; full_name: string; phone: string | null }
export function SendAlertForm({ donors, selectedId, onClose }: { donors: Recipient[]; selectedId?: number; onClose: () => void }) {
  const { busy, mutate } = useBank(); const [error, setError] = useState('');
  return <Modal title="Send private health alert" subtitle="Only the selected donor and your institution can view the message." onClose={() => { if (!busy) onClose(); }}><form onSubmit={async event => {
    event.preventDefault(); const fields = new FormData(event.currentTarget); setError('');
    try { await mutate('/institution/health-alerts', { donorId: Number(fields.get('donorId')), subject: fields.get('subject'), message: fields.get('message') }, 'Private health alert sent to the donor’s inbox.'); onClose(); } catch (failure) { setError((failure as Error).message); }
  }}><div className="modal-body form-stack"><label>Donor<select name="donorId" required defaultValue={selectedId || ''}><option value="" disabled>Select a donor</option>{donors.map(donor => <option key={donor.id} value={donor.id}>{donor.full_name} · #{donor.id}{donor.phone ? ` · ${donor.phone}` : ''}</option>)}</select></label><label>Subject<input name="subject" required maxLength={150} placeholder="e.g. Follow-up after your donation" /></label><label>Private message<textarea name="message" required maxLength={2000} rows={5} placeholder="Enter the message approved by your clinical team" /></label><FormError error={error} /></div><div className="modal-footer"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy || !donors.length}>{busy ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}Send alert</button></div></form></Modal>;
}

export function HealthAlertsPage({ embedded = false }: { embedded?: boolean }) {
  const { api, revision } = useBank(); const [alerts, setAlerts] = useState<HealthAlert[]>([]), [donors, setDonors] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const [create, setCreate] = useState(false), [selected, setSelected] = useState<HealthAlert | null>(null), [search, setSearch] = useState(''), [page, setPage] = useState(1);
  useEffect(() => { let active = true; Promise.all([api.request<{ alerts: HealthAlert[] }>('/institution/health-alerts'), api.request<{ donors: Recipient[] }>('/institution/health-alerts/recipients')]).then(([sent, recipients]) => { if (active) { setAlerts(sent.alerts); setDonors(recipients.donors); setError(''); } }).catch(failure => { if (active) setError(failure.message); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [api, revision, retry]);
  const filtered = alerts.filter(alert => `${alert.full_name} ${alert.subject} ${alert.phone || ''}`.toLowerCase().includes(search.toLowerCase()));
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / 8)));
  return <div className="bank-subpage health-workspace">{!embedded && <PageHeading eyebrow="PRIVATE DONOR FOLLOW-UP" title={embedded ? 'Sent health alerts' : 'Health alerts'} description="Keep the conversation going after a donation, with a private message to your donor."><button className="button primary" disabled={loading || !!error || !donors.length} onClick={() => setCreate(true)}><Plus size={17} />Send alert</button></PageHeading>}
    <div className="workspace-metrics workspace-metrics-three">
      <WorkspaceMetric label="Messages sent" value={loading ? '—' : alerts.length} note="In your recent message history" icon={Send} />
      <WorkspaceMetric label="Eligible recipients" value={loading ? '—' : donors.length} note="Donors in your institution’s records" icon={Users} tone="metric-green" />
      <WorkspaceMetric label="Donors contacted" value={loading ? '—' : new Set(alerts.map(a => a.donor_id)).size} note="Across the messages listed below" icon={Mail} tone="metric-red" />
    </div><FormError error={error} />{error && <button className="text-button" onClick={() => { setLoading(true); setRetry(n => n + 1); }}>Retry alerts</button>}
    <div className="workspace-content-grid"><section className="card workspace-records"><div className="workspace-section-heading"><div><h2>Sent alerts</h2><p>Your institution’s private follow-up history.</p></div><span className="workspace-heading-tag"><LockKeyhole size={14} />Private</span></div>
      <div className="table-toolbar"><SearchBox value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Search by donor, phone or subject" /><span className="workspace-result-count">{filtered.length} {filtered.length === 1 ? 'message' : 'messages'}</span></div>
      <div className="table-scroll"><DataTable><thead><tr><th>Recipient</th><th>Message</th><th>Sent</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>{filtered.slice((current - 1) * 8, current * 8).map(alert => <tr key={alert.id}><td><div className="workspace-person"><span className="workspace-avatar">{memberInitials(alert.full_name)}</span><div><strong>{alert.full_name}</strong><small>{alert.phone || `Donor #${alert.donor_id}`}</small></div></div></td><td className="health-message-cell" data-label="Message"><button className="workspace-message-subject" onClick={() => setSelected(alert)}>{alert.subject}</button><small><LockKeyhole size={11} />Private health message</small></td><td data-label="Sent"><span className="workspace-date">{formatDate(alert.created_at)}</span><small className="workspace-sender" title={alert.sent_by_email}>{alert.sent_by_email || 'Account unavailable'}</small></td><td><button className="workspace-row-action" aria-label={`View message: ${alert.subject}`} onClick={() => setSelected(alert)}><Eye size={14} />View</button></td></tr>)}</tbody></DataTable></div>
      {!filtered.length && <div className="workspace-empty">{loading ? <LoaderCircle size={30} className="spin" /> : <Mail size={30} />}<h3>{loading ? 'Loading your messages' : search ? 'No matching alerts' : 'A thoughtful follow-up starts here'}</h3><p>{search ? 'Try a different donor name, phone number or subject.' : donors.length ? 'Send a private message to a donor from your institution’s records. Your sent messages will appear here.' : 'After your institution confirms a donation, that donor becomes available for private follow-up.'}</p>{!loading && !search && donors.length > 0 && <button className="button secondary" disabled={!!error} onClick={() => setCreate(true)}><Plus size={15} />Send your first alert</button>}</div>}
      <Pagination page={current} total={filtered.length} size={8} onChange={setPage} /></section>
      </div>
    {create && <SendAlertForm donors={donors} onClose={() => setCreate(false)} />}{selected && <Modal title={selected.subject} subtitle={`Private message to ${selected.full_name}`} onClose={() => setSelected(null)}><div className="modal-body form-stack"><p className="private-message">{selected.message}</p><small className="muted">Sent by {selected.sent_by_email || 'Account unavailable'} · {formatDate(selected.created_at, true)}</small></div><div className="modal-footer"><button className="button primary" onClick={() => setSelected(null)}>Close</button></div></Modal>}
  </div>;
}

function TeamAction({ member, onClose }: { member?: Staff; onClose: () => void }) {
  const { mutate, busy } = useBank(); const [error, setError] = useState('');
  return <Modal title={member ? `${member.status === 'active' ? 'Suspend' : 'Activate'} teammate?` : 'Add a teammate'} subtitle={member?.email || 'Create a login for someone at your blood bank.'} onClose={() => { if (!busy) onClose(); }}><form onSubmit={async event => {
    event.preventDefault(); setError(''); const fields = new FormData(event.currentTarget);
    try { await mutate(member ? `/institution/staff/${member.id}/status` : '/institution/staff', member ? { status: member.status === 'active' ? 'suspended' : 'active' } : { email: fields.get('email'), password: fields.get('password') }, member ? 'Teammate access updated.' : 'Teammate created. Share the temporary credentials securely.', member ? 'PATCH' : 'POST'); onClose(); } catch (failure) { setError((failure as Error).message); }
  }}><div className="modal-body form-stack">{member ? <p>{member.status === 'active' ? 'Their sessions will be revoked immediately. Their existing records remain available.' : 'They can sign in again using their existing credentials.'}</p> : <><label>Login email<input name="email" type="email" required maxLength={255} autoComplete="off" /></label><label>Temporary password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" /><small>8–128 characters with uppercase, lowercase, a number and a symbol. Save and share it securely; it cannot be retrieved later.</small></label></>}<FormError error={error} /></div><div className="modal-footer"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy ? <LoaderCircle size={16} className="spin" /> : <Users size={16} />}{member ? member.status === 'active' ? 'Suspend teammate' : 'Activate teammate' : 'Create teammate'}</button></div></form></Modal>;
}

export function TeamPage() {
  const { data, api } = useBank(); const [selected, setSelected] = useState<Staff | 'new' | null>(null);
  const [search, setSearch] = useState(''), [status, setStatus] = useState('All'), [page, setPage] = useState(1);
  const primary = data.staff.some(s => s.email === api.email && s.is_bank_account);
  const members = data.staff.filter(s => (status === 'All' || s.status === status) && s.email.toLowerCase().includes(search.trim().toLowerCase()));
  const current = Math.min(page, Math.max(1, Math.ceil(members.length / 8)));
  return <div className="bank-subpage team-workspace"><PageHeading eyebrow="PEOPLE & ACCESS" title="Your team" description="One institution. One team. Manage the people who keep your bank running.">{primary && <button className="button primary" onClick={() => setSelected('new')}><UserPlus size={17} />Add teammate</button>}</PageHeading>
    <div className="workspace-metrics">
      <WorkspaceMetric label="Team members" value={data.staff.length} note="Accounts linked to this institution" icon={Users} />
      <WorkspaceMetric label="Active accounts" value={data.staff.filter(s => s.status === 'active').length} note="Account access is enabled" icon={UserCheck} tone="metric-green" />
      <WorkspaceMetric label="Password change needed" value={data.staff.filter(s => s.status === 'active' && s.must_change_password).length} note="Active accounts with a temporary password" icon={KeyRound} tone="metric-amber" />
      <WorkspaceMetric label="Suspended accounts" value={data.staff.filter(s => s.status === 'suspended').length} note="Access to this workspace is paused" icon={LockKeyhole} tone="metric-red" />
    </div>
    <div className="workspace-content-grid"><section className="card workspace-records"><div className="workspace-section-heading"><div><h2>Team directory</h2><p>Account access and setup status in one place.</p></div><span className="workspace-heading-tag"><ShieldCheck size={14} />Institution only</span></div>
      <div className="workspace-controls team-controls"><div className="workspace-filter-pills" role="group" aria-label="Team account status">{['All', 'active', 'suspended'].map(value => <button key={value} aria-pressed={status === value} className={status === value ? 'is-selected' : ''} onClick={() => { setStatus(value); setPage(1); }}>{value === 'All' ? 'All members' : value === 'active' ? 'Active' : 'Suspended'}<span>{data.staff.filter(s => value === 'All' || s.status === value).length}</span></button>)}</div><SearchBox value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Search team by email" /></div>
      <div className="table-scroll"><DataTable><thead><tr><th>Team member</th><th>Role</th><th>Access</th><th>Account setup</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>{members.slice((current - 1) * 8, current * 8).map(member => <tr key={member.id}><td><div className="workspace-person"><span className={`workspace-avatar ${member.is_bank_account ? 'avatar-admin' : ''}`}>{memberInitials(member.email)}</span><div><strong className="team-email">{member.email}</strong><small>{member.email === api.email ? <span className="workspace-you">Your account</span> : `Member #${String(member.id).padStart(3, '0')}`}</small></div></div></td><td data-label="Role"><span className={`workspace-role ${member.is_bank_account ? 'role-admin' : ''}`}>{member.is_bank_account && <ShieldCheck size={13} />}{member.is_bank_account ? 'Blood bank admin' : 'Institution staff'}</span></td><td data-label="Access"><Badge status={member.status} /></td><td data-label="Account setup"><span className={`workspace-account-state ${member.must_change_password ? 'setup-pending' : ''}`}>{member.must_change_password ? <KeyRound size={14} /> : <Check size={14} />}{member.must_change_password ? 'Password change needed' : 'Password set'}</span></td><td>{primary && !member.is_bank_account ? <button className={`workspace-row-action ${member.status === 'active' ? 'action-suspend' : ''}`} onClick={() => setSelected(member)}>{member.status === 'active' ? 'Suspend' : 'Activate'}<ChevronRight size={14} /></button> : <span className="workspace-managed"><LockKeyhole size={12} />{member.is_bank_account ? 'Super admin managed' : 'View only'}</span>}</td></tr>)}</tbody></DataTable></div>
      {!members.length && <div className="workspace-empty"><Users size={30} /><h3>No team members match</h3><p>Try another email or choose a different account status.</p><button className="button secondary" onClick={() => { setSearch(''); setStatus('All'); }}>Clear filters</button></div>}
      <Pagination page={current} total={members.length} size={8} onChange={setPage} /></section>
      </div>
    {selected && <TeamAction member={selected === 'new' ? undefined : selected} onClose={() => setSelected(null)} />}
  </div>;
}
