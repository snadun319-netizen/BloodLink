import { DataTable } from '../components';
import { useEffect, useRef, useState } from 'react';
import { Check, ClipboardCheck, LoaderCircle, RefreshCw, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Modal, formatDate } from '../components';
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
  const operationKey=useRef(crypto.randomUUID());
  useEffect(()=>{if(review)return;let active=true;api.request<Details>(`/institution/donors/${id}`).then(result=>{
    if(active){setDetails(result);setError('');setDate(current=>current||result.today);}
  }).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[api,id,revision,retry,review]);
  const visit=details?.visits.find(v=>['confirmed','arrived'].includes(v.status));
  const options=visit?.status==='confirmed'?['arrived','no_show']:visit?.status==='arrived'?['not_collected','collected']:[];
  const selected=options.includes(outcome)?outcome:options[0]||'';
  const donor=details?.donor;
  const activeDonor=donor?.status==='active';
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
        <section className="visit-outcome-section"><div className="visit-section-heading"><div><h3>{visit?'Current visit':'New visit'}</h3><p>{visit?.request_id?`Linked request ${requestCode(visit.request_id)}`:visit?'Walk-in visit':'Record arrival after checking the donor’s identity.'}</p></div>{visit&&<span className={`visit-status visit-${visit.status}`}>{visitLabels[visit.status]}</span>}</div>
          {!activeDonor?<p className="error-message">An active donor account is required to record a visit.</p>:!visit&&details.requests.length>0?<div className="inline-actions"><button className="button primary" disabled={busy} onClick={()=>void save(`/requests/${details.requests[0].id}/attendance`,{donorId:id},'Attendance confirmed. The donor has been notified.')}>Confirm attendance for {requestCode(details.requests[0].id)}</button></div>:!visit?<>
            <label className="visit-check"><input type="checkbox" checked={identity} onChange={e=>setIdentity(e.target.checked)}/><span>I checked this donor’s identity in person.</span></label>
            <button className="button primary" disabled={busy||!identity} onClick={()=>void save(`/institution/donors/${id}/visits`,{identityConfirmed:true,operationKey:operationKey.current},'Arrival recorded. Assessment is pending.')}><UserCheck size={16}/>Record walk-in arrival</button>
          </>:<form onSubmit={event=>{event.preventDefault();setError('');if(!identity)return;setReview(true);}}>
            <div className="form-grid"><label>Visit outcome<select name="visitOutcome" value={selected} disabled={review||busy} onChange={e=>{setOutcome(e.target.value);setIdentity(false);operationKey.current=crypto.randomUUID();}}>{options.map(value=><option value={value} key={value}>{visitLabels[value]}</option>)}</select></label>
              {selected==='collected'&&<label>Collection date<input name="collectionDate" type="date" required value={date} min={visit.arrived_at?new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(visit.arrived_at)):details.today} max={details.today} disabled={review||busy} onChange={e=>setDate(e.target.value)}/></label>}
            </div>
            <label className="visit-check"><input type="checkbox" required checked={identity} disabled={review||busy} onChange={e=>setIdentity(e.target.checked)}/><span>{selected==='collected'?'I verified this donor’s identity and the completed collection of one unit.':selected==='no_show'?'I verified that the donor did not attend.':'I verified this donor’s identity and the selected visit outcome.'}</span></label>
            <p className="visit-impact">{selected==='collected'?'Updates donation history, recorded interval and linked request collection progress. Available stock must be updated separately in Inventory.':'Records attendance or the visit outcome only. Donation history and inventory stay unchanged.'}</p>
            {review?<div className="bank-confirm-panel" role="group" aria-label="Review visit outcome"><strong>Save “{visitLabels[selected]}” for Donor #{id}?</strong>{selected==='collected'&&<p>One unit · {donor.blood_group} · {formatDate(date)}</p>}<div className="inline-actions"><button type="button" className="button secondary" disabled={busy} onClick={()=>setReview(false)}>Go back</button><button type="button" className="button primary" disabled={busy} onClick={()=>void save(`/institution/donors/${id}/visits/${visit.id}/outcome`,{outcome:selected,expectedVersion:visit.version,collectionDate:selected==='collected'?date:undefined,identityConfirmed:true,operationKey:operationKey.current},selected==='collected'?'Donation recorded. Update available stock separately in Inventory.':'Visit outcome saved.')}><Check size={16}/>{busy?'Saving…':'Save outcome'}</button></div></div>:<button className="button primary" disabled={busy||!identity||(selected==='collected'&&!donor.blood_group_verified)}><ClipboardCheck size={16}/>Review outcome</button>}
          </form>}
        </section>
        <section><h3>Donation history</h3>{details.donations.length?<div className="table-scroll"><DataTable><thead><tr><th>Date</th><th>Institution</th><th>Collection</th></tr></thead><tbody>{details.donations.map(d=><tr key={d.id}><td>{formatDate(d.donation_date)}</td><td>{d.institution}</td><td>{d.units_donated} unit · {d.blood_group||'Group not recorded'}</td></tr>)}</tbody></DataTable></div>:<p className="muted">No completed donations recorded.</p>}</section>
        <section><h3>Visits at this institution</h3>{details.visits.length?details.visits.map(v=><article className="visit-history-row" key={v.id}><div><strong>{visitLabels[v.status]}</strong><small>{v.request_id?requestCode(v.request_id):'Walk-in'} · {formatDate(v.created_at,true)}</small></div><ol className="visit-event-list">{v.events?.map((e,index)=><li key={index}>{visitLabels[e.status]} <time>{formatDate(e.created_at,true)}</time></li>)}</ol></article>):<p className="muted">No visits recorded here.</p>}</section>
      </>}
    </div><div className="modal-footer"><button className="button secondary" disabled={busy} onClick={onClose}>Close</button><Link className="button secondary" to="/bank/stock" aria-disabled={busy} onClick={event=>{if(busy)event.preventDefault();else onClose();}}>Open inventory</Link></div>
  </Modal>;
}
