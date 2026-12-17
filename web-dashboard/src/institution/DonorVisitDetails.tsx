import { DataTable, Modal, Pagination, formatDate } from '../components';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, ClipboardCheck, LoaderCircle, RefreshCw, UserCheck } from 'lucide-react';
import { requestCode, useBank } from './context';
import './donor-visits.css';

import { visitLabels } from './visitLabels';
interface Visit { id:number;status:string;version:number;request_id:number|null;created_at:string;arrived_at:string|null;events:{status:string;created_at:string}[]|null }
interface Details {
  donor:{id:number;full_name:string;phone:string|null;blood_group:string;blood_group_verified:boolean;masked_nic:string|null;status:string;district:string|null;total_donations:number;last_donation_date:string|null;next_eligible_date:string|null};
  visits:Visit[];requests:{id:number}[];today:string;
  donations:{id:number;donation_date:string;institution:string;blood_group:string|null;units_donated:number}[];
}
export function DonorLookup({ onFound }: {onFound:(id:number)=>void}) {
  const { api }=useBank();
  const [type,setType]=useState('id'),[value,setValue]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  return <form className="donor-lookup" onSubmit={async event=>{
    event.preventDefault();setError('');setLoading(true);
    try { const result=await api.request<Details>('/institution/donors/lookup','POST',{type,value});onFound(result.donor.id);setValue(''); }
    catch(failure) {setError((failure as Error).message);} finally {setLoading(false);}
  }}><div className="donor-lookup-heading"><UserCheck size={20}/><div><h2>Find an arriving donor</h2><p>Look up their exact Donor ID or NIC.</p></div></div>
    <label>Find by<select aria-label="Lookup identifier type" value={type} onChange={event=>{setType(event.target.value);setValue('');setError('');}}><option value="id">Donor ID</option><option value="nic">NIC number</option></select></label>
    <label>{type==='id'?'Donor ID':'NIC number'}<input name="donorIdentifier" required maxLength={type==='id'?11:12} autoComplete="off" value={value} onChange={event=>setValue(event.target.value)} placeholder={type==='id'?'e.g. #1042':'Enter exact NIC'}/></label>
    <button className="button primary" disabled={loading}>{loading?<LoaderCircle size={16} className="spin"/>:<UserCheck size={16}/>}Find donor</button>
    {error&&<p className="error-message" role="alert">{error}</p>}
  </form>;
}
export function DonorVisitDetails({ id,onClose }: {id:number;onClose:()=>void}) {
  const {api,mutate,busy,revision}=useBank();
  const [details,setDetails]=useState<Details|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  const [outcome,setOutcome]=useState(''),[date,setDate]=useState(''),[identity,setIdentity]=useState(false),[review,setReview]=useState(false);
  const [expandedVisit, setExpandedVisit] = useState<number | null>(null);
  const [visitFilter, setVisitFilter] = useState<'all' | 'collected' | 'other'>('all');
  const [visitPage, setVisitPage] = useState(1);
  const [donationPage, setDonationPage] = useState(1);
  const operationKey=useRef(crypto.randomUUID());
  useEffect(()=>{if(review)return;let active=true;api.request<Details>(`/institution/donors/${id}`).then(result=>{
    if(active){setDetails(result);setError('');setDate(current=>current||result.today);}
  }).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[api,id,revision,retry,review]);
  const visit=details?.visits.find(v=>['confirmed','arrived'].includes(v.status));
  const options=visit?.status==='confirmed'?['arrived','no_show']:visit?.status==='arrived'?['not_collected','collected']:[];
  const selected=options.includes(outcome)?outcome:options[0]||'';
  const donor=details?.donor;
  const activeDonor=donor?.status==='active';
  const PAGE_SIZE = 5;
  const currentDonationPage = Math.min(donationPage, Math.max(1, Math.ceil((details?.donations.length || 0) / PAGE_SIZE)));
  const filteredVisits = (details?.visits || []).filter(v => visitFilter === 'all' ? true : visitFilter === 'collected' ? v.status === 'collected' : v.status !== 'collected');
  const currentVisitPage = Math.min(visitPage, Math.max(1, Math.ceil(filteredVisits.length / PAGE_SIZE)));
  const reset=()=>{setReview(false);setIdentity(false);setOutcome('');operationKey.current=crypto.randomUUID();};
  async function save(path:string,body:unknown,message:string) {
    setError('');try {await mutate(path,body,message);reset();}catch(failure){setError((failure as Error).message);}
  }
  return <Modal wide title={donor?.full_name||'Donor details'} subtitle={`Donor #${id} · Visit and collection records`} onClose={()=>{if(!busy)onClose();}}>
    <div className="modal-body form-stack donor-visit-details">
      {error&&<div className="error-message" role="alert">{error}</div>}
      <div className="inline-actions"><button className="text-button" disabled={busy} onClick={()=>{reset();setRetry(n=>n+1);}}><RefreshCw size={14}/>Refresh details</button></div>
      {!details&&!error&&<LoaderCircle size={24} className="spin"/>}
      {details&&donor&&<>
        <div className="visit-identity"><span className="workspace-blood-group">{donor.blood_group}</span><div><strong>Donor #{donor.id}</strong><small>{donor.blood_group_verified?'Verified blood group':'Blood group not verified'} · {donor.status}</small></div><span className="visit-nic">NIC {donor.masked_nic||'Not recorded'}</span></div>
        <dl className="visit-facts"><div><dt>Contact</dt><dd>{donor.phone||'Not recorded'}</dd></div><div><dt>District</dt><dd>{donor.district||'Not recorded'}</dd></div><div><dt>Recorded donations</dt><dd>{donor.total_donations}</dd></div><div><dt>Last donation</dt><dd>{donor.last_donation_date?formatDate(donor.last_donation_date):'No recorded donations'}</dd></div><div><dt>Next eligible date</dt><dd>{donor.next_eligible_date?formatDate(donor.next_eligible_date):'No restriction recorded'}</dd></div></dl>
        {visit&&<section className="visit-outcome-section"><div className="visit-section-heading"><div><h3>Current visit</h3><p>{visit.request_id?`Linked request ${requestCode(visit.request_id)}`:'Walk-in visit'}</p></div><span className={`visit-status visit-${visit.status}`}>{visitLabels[visit.status]}</span></div>
          {!activeDonor?<p className="error-message">An active donor account is required to record a visit.</p>:<form onSubmit={event=>{event.preventDefault();setError('');if(!identity)return;setReview(true);}}>
            <div className="form-grid"><label>Visit outcome<select name="visitOutcome" value={selected} disabled={review||busy} onChange={e=>{setOutcome(e.target.value);setIdentity(false);operationKey.current=crypto.randomUUID();}}>{options.map(value=><option value={value} key={value}>{visitLabels[value]}</option>)}</select></label>
              {selected==='collected'&&<label>Collection date<input name="collectionDate" type="date" required value={date} min={visit.arrived_at?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(visit.arrived_at)):details.today} max={details.today} disabled={review||busy} onChange={e=>setDate(e.target.value)}/></label>}
            </div>
            <label className="visit-check"><input type="checkbox" required checked={identity} disabled={review||busy} onChange={e=>setIdentity(e.target.checked)}/><span>{selected==='collected'?'I verified this donor’s identity and the completed collection of one unit.':selected==='no_show'?'I verified that the donor did not attend.':'I verified this donor’s identity and the selected visit outcome.'}</span></label>
            <p className="visit-impact">{selected==='collected'?'Updates donation history, recorded interval and linked request collection progress. Available stock must be updated separately in Inventory.':'Records attendance or the visit outcome only. Donation history and inventory stay unchanged.'}</p>
            {review?<div className="bank-confirm-panel" role="group" aria-label="Review visit outcome"><strong>Save “{visitLabels[selected]}” for Donor #{id}?</strong>{selected==='collected'&&<p>One unit · {donor.blood_group} · {formatDate(date)}</p>}<div className="inline-actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>setReview(false)}>Go back</button><button type="button" className="button primary" disabled={busy} onClick={()=>void save(`/institution/donors/${id}/visits/${visit.id}/outcome`,{outcome:selected,expectedVersion:visit.version,collectionDate:selected==='collected'?date:undefined,identityConfirmed:true,operationKey:operationKey.current},selected==='collected'?'Donation recorded. Update available stock separately in Inventory.':'Visit outcome saved.')}><Check size={16}/>{busy?'Saving…':'Save outcome'}</button></div></div>:<button className="button primary" disabled={busy||!identity||(selected==='collected'&&!donor.blood_group_verified)}><ClipboardCheck size={16}/>Review outcome</button>}
          </form>}
        </section>}
        <section className="visit-history-section">
          <div className="visit-history-header"><h3>Donation history {details.donations.length > 0 && <span className="count-chip">{details.donations.length}</span>}</h3></div>
          {details.donations.length ? <div className="visit-history-panel"><div className="table-scroll"><DataTable><thead><tr><th>Date</th><th>Institution</th><th>Collection</th></tr></thead><tbody>{details.donations.slice((currentDonationPage - 1) * PAGE_SIZE, currentDonationPage * PAGE_SIZE).map(d => <tr key={d.id}><td>{formatDate(d.donation_date)}</td><td>{d.institution}</td><td>{d.units_donated} unit · {d.blood_group || 'Group not recorded'}</td></tr>)}</tbody></DataTable></div>{details.donations.length > PAGE_SIZE && <Pagination page={currentDonationPage} total={details.donations.length} size={PAGE_SIZE} onChange={setDonationPage} />}</div> : <p className="muted">No completed donations recorded.</p>}
        </section>
        <section className="visit-history-section">
          <div className="visit-history-header">
            <h3>Visits at this institution {details.visits.length > 0 && <span className="count-chip">{details.visits.length}</span>}</h3>
            {details.visits.length > PAGE_SIZE && <div className="visit-filter-pills" role="group" aria-label="Filter visits">
              {([['all', 'All'], ['collected', 'Collected'], ['other', 'Other']] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={visitFilter === key} className={visitFilter === key ? 'is-selected' : ''} onClick={() => { setVisitFilter(key); setVisitPage(1); }}>{label}</button>
              ))}
            </div>}
          </div>
          {details.visits.length ? (filteredVisits.length ? <div className="visit-history-panel">
            {filteredVisits.slice((currentVisitPage - 1) * PAGE_SIZE, currentVisitPage * PAGE_SIZE).map(v => {
              const events = v.events || [];
              const lastTime = events.length ? events[events.length - 1].created_at : v.created_at;
              const isOpen = expandedVisit === v.id;
              return <article className={`visit-history-row ${isOpen ? 'is-open' : ''}`} key={v.id}>
                <button type="button" className="visit-history-summary" aria-expanded={isOpen} onClick={() => setExpandedVisit(isOpen ? null : v.id)}>
                  <span className={`visit-status visit-${v.status}`}>{visitLabels[v.status]}</span>
                  <span className="visit-history-source">{v.request_id ? requestCode(v.request_id) : 'Walk-in'}</span>
                  <time className="visit-history-time">{formatDate(lastTime, true)}</time>
                  {events.length > 0 && <span className="visit-history-toggle">{events.length} {events.length === 1 ? 'step' : 'steps'}<ChevronDown size={14} className={isOpen ? 'is-rotated' : ''} /></span>}
                </button>
                {isOpen && events.length > 0 && <ol className="visit-step-trail">{events.map((e, index) => <li key={index}>{index > 0 && <ChevronRight size={12} aria-hidden="true" />}<span>{visitLabels[e.status]}</span><time>{formatDate(e.created_at, true)}</time></li>)}</ol>}
              </article>;
            })}
            {filteredVisits.length > PAGE_SIZE && <Pagination page={currentVisitPage} total={filteredVisits.length} size={PAGE_SIZE} onChange={setVisitPage} />}
          </div> : <p className="muted">No visits match this filter.</p>) : <p className="muted">No visits recorded here.</p>}
        </section>
      </>}
    </div><div className="modal-footer"><button className="button secondary" disabled={busy} onClick={onClose}>Close</button></div>
  </Modal>;
}
