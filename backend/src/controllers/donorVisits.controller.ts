import crypto from 'node:crypto';
import { Response } from 'express';
import { PoolClient } from 'pg';
import { AuthRequest } from '../middleware/auth.middleware';
import { positiveId } from '../middleware/validation.middleware';
import { transaction, HttpError } from '../transaction';
import { donationIntervalEnforced } from '../config/donationInterval';
import { audit, lockDonor, lockRequest, donationIntervalDays, requestBloodGroups, queueNotificationPush } from '../services/coordination.service';

function uuid(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) throw new HttpError(400, 'Refresh the donor details and try again.');
  return value;
}
async function institution(client: PoolClient, req: AuthRequest) {
  const org = (await client.query("SELECT * FROM organizations WHERE id=$1 AND is_active AND verification_status='approved' FOR SHARE", [req.user!.orgId])).rows[0];
  if (!org) throw new HttpError(403, 'An active approved institution is required');
  return org;
}
async function notice(client: PoolClient, donorId: number, title: string, message: string, key: string) {
  const row = (await client.query(`INSERT INTO notifications(donor_id,title,message,kind,category,dedupe_key)
    VALUES ($1,$2,$3,'community_impact','system',$4) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`, [donorId,title,message,key])).rows[0];
  if (row) await queueNotificationPush(client, [row.id]);
}
async function detail(client: PoolClient, req: AuthRequest, id: number) {
  const org = await institution(client, req);
  // Exact ID lookup is allowed across districts for blood banks, not general profile editing.
  const donor = (await client.query(`SELECT u.id,u.status,dp.full_name,dp.phone,dp.blood_group,dp.blood_group_verified,dp.district,
    CASE WHEN dp.nic IS NOT NULL THEN LEFT(dp.nic,2)||'••••••'||RIGHT(dp.nic,2) END AS masked_nic,
    (SELECT COUNT(*)::integer FROM donations WHERE donor_id=u.id) AS total_donations,
    GREATEST(dp.last_donation_date,(SELECT MAX(donation_date) FROM donations WHERE donor_id=u.id)) AS last_donation_date,
    GREATEST(dp.next_eligible_date,dp.last_donation_date+$3::integer,
      (SELECT MAX(donation_date)+$3::integer FROM donations WHERE donor_id=u.id)) AS next_eligible_date
    FROM users u JOIN donor_profiles dp ON dp.user_id=u.id WHERE u.id=$1 AND u.role='donor'
    AND ($4::boolean OR EXISTS(SELECT 1 FROM donations WHERE donor_id=u.id AND organization_id=$2)
      OR EXISTS(SELECT 1 FROM notifications n JOIN blood_requests r ON r.id=n.request_id WHERE n.donor_id=u.id AND r.organization_id=$2 AND n.response_status='accepted'))`, [id,org.id,donationIntervalDays(),org.type==='bloodbank'])).rows[0];
  if (!donor) throw new HttpError(404, 'Donor not found. Check the exact Donor ID or NIC.');
  const visits = (await client.query(`SELECT v.*,r.status AS request_status,r.required_units,
    (SELECT json_agg(e ORDER BY e.id) FROM (SELECT id,status,created_at FROM donor_visit_events WHERE visit_id=v.id) e) AS events
    FROM donor_visits v LEFT JOIN blood_requests r ON r.id=v.request_id WHERE v.donor_id=$1 AND v.organization_id=$2 ORDER BY v.id DESC LIMIT 50`, [id,org.id])).rows;
  const requests = (await client.query(`SELECT r.id,r.status,r.required_units FROM notifications n JOIN blood_requests r ON r.id=n.request_id
    WHERE n.donor_id=$1 AND r.organization_id=$2 AND n.response_status='accepted' AND n.closed_at IS NULL
    AND r.status='Active' AND r.approval_status='Approved' AND (r.expires_at IS NULL OR r.expires_at>NOW()) ORDER BY r.id DESC`, [id,org.id])).rows;
  const donations = (await client.query(`SELECT d.id,d.donation_date,d.units_donated,d.blood_group,o.name AS institution
    FROM donations d JOIN organizations o ON o.id=d.organization_id WHERE d.donor_id=$1 ORDER BY d.donation_date DESC,d.id DESC LIMIT 50`, [id])).rows;
  return { donor,visits,requests,donations,today:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()) };
}
export async function donorVisitDetails(req: AuthRequest, res: Response) {
  res.json(await transaction(client=>detail(client,req,positiveId(req.params.id))));
}
export async function lookupVisitDonor(req: AuthRequest, res: Response) {
  const { type,value } = req.body;
  const result = await transaction(async client => {
    await institution(client,req);
    let id: number;
    if (type==='id') id=positiveId(typeof value==='string'?value.trim().replace(/^#/, ''):value);
    else if (type==='nic' && typeof value==='string' && /^(?:\d{9}[VX]|\d{12})$/i.test(value.trim())) {
      const found=(await client.query('SELECT user_id FROM donor_profiles WHERE UPPER(nic)=$1',[value.trim().toUpperCase()])).rows[0];
      if (!found) throw new HttpError(404,'Donor not found. Check the exact Donor ID or NIC.');
      id=found.user_id;
    } else throw new HttpError(400,'Enter an exact Donor ID or valid NIC number.');
    const result=await detail(client,req,id);
    await audit(client,req,'DONOR_VISIT_LOOKUP','donor',id); // Never store the submitted NIC in audit metadata.
    return result;
  });
  res.json(result);
}
export async function confirmAttendance(req: AuthRequest, res: Response) {
  const requestId=positiveId(req.params.id),donorId=positiveId(req.body.donorId);
  const visit=await transaction(async client=>{
    const request=await lockRequest(client,requestId);
    if (String(request.organization_id)!==req.user!.orgId) throw new HttpError(403,'This request belongs to another institution');
    await lockDonor(client,donorId);
    const existing=(await client.query('SELECT * FROM donor_visits WHERE request_id=$1 AND donor_id=$2',[requestId,donorId])).rows[0];
    if (existing) return existing;
    if (request.status!=='Active' || request.approval_status!=='Approved') throw new HttpError(409,'An open approved request is required');
    const response=await client.query("SELECT id FROM notifications WHERE request_id=$1 AND donor_id=$2 AND response_status='accepted' AND closed_at IS NULL",[requestId,donorId]);
    if (!response.rowCount) throw new HttpError(409,'The donor must first accept this request');
    if ((await client.query("SELECT id FROM donor_visits WHERE donor_id=$1 AND organization_id=$2 AND status IN ('confirmed','arrived')",[donorId,request.organization_id])).rowCount) throw new HttpError(409,'Open the donor’s existing visit in Donors.');
    const key=crypto.randomUUID();
    const row=(await client.query(`INSERT INTO donor_visits(donor_id,organization_id,request_id,status,creation_key,created_by) VALUES($1,$2,$3,'confirmed',$4,$5) RETURNING *`,[donorId,request.organization_id,requestId,key,req.user!.id])).rows[0];
    await client.query("INSERT INTO donor_visit_events(visit_id,status,actor_id,operation_key) VALUES($1,'confirmed',$2,$3)",[row.id,req.user!.id,key]);
    await notice(client,donorId,'Attendance confirmed',`${request.hospital_name} has confirmed your attendance for request #${requestId}. Show your Donor ID when you arrive. You can cancel your mission if you cannot attend.`,`attendance:${row.id}`);
    await audit(client,req,'DONOR_ATTENDANCE_CONFIRMED','donor_visit',row.id,{requestId,donorId});
    return row;
  });
  res.json({visit});
}
export async function startDonorVisit(req: AuthRequest, res: Response) {
  const donorId=positiveId(req.params.id),key=uuid(req.body.operationKey);
  if (req.body.identityConfirmed!==true) throw new HttpError(400,'Verify the donor’s identity before recording arrival.');
  const visit=await transaction(async client=>{
    const org=await institution(client,req);
    await lockDonor(client,donorId);
    await detail(client,req,donorId);
    const prior=(await client.query('SELECT * FROM donor_visits WHERE creation_key=$1',[key])).rows[0];
    if (prior) {
      if (prior.donor_id!==donorId || prior.organization_id!==org.id) throw new HttpError(409,'This operation belongs to another visit. Refresh the donor details.');
      return prior;
    }
    if ((await client.query("SELECT id FROM donor_visits WHERE donor_id=$1 AND organization_id=$2 AND status IN ('confirmed','arrived')",[donorId,org.id])).rowCount) throw new HttpError(409,'This donor already has an open visit. Refresh their details.');
    if ((await client.query(`SELECT n.id FROM notifications n JOIN blood_requests r ON r.id=n.request_id WHERE n.donor_id=$1 AND r.organization_id=$2 AND n.response_status='accepted' AND n.closed_at IS NULL AND r.status='Active' AND r.approval_status='Approved' AND (r.expires_at IS NULL OR r.expires_at>NOW())`,[donorId,org.id])).rowCount) throw new HttpError(409,'Confirm attendance for the accepted request before recording arrival.');
    const row=(await client.query(`INSERT INTO donor_visits(donor_id,organization_id,status,creation_key,created_by,arrived_at) VALUES($1,$2,'arrived',$3,$4,NOW()) RETURNING *`,[donorId,org.id,key,req.user!.id])).rows[0];
    await client.query("INSERT INTO donor_visit_events(visit_id,status,actor_id,operation_key) VALUES($1,'arrived',$2,$3)",[row.id,req.user!.id,key]);
    await audit(client,req,'DONOR_VISIT_STARTED','donor_visit',row.id,{donorId});
    return row;
  });
  res.json({visit});
}
export async function recordVisitOutcome(req: AuthRequest, res: Response) {
  const donorId=positiveId(req.params.id),visitId=positiveId(req.params.visitId),key=uuid(req.body.operationKey);
  const {outcome,expectedVersion,collectionDate}=req.body;
  if (!['arrived','not_collected','no_show','collected'].includes(outcome) || !Number.isInteger(expectedVersion)) throw new HttpError(400,'Select a valid visit outcome and refresh the donor details.');
  if (req.body.identityConfirmed!==true) throw new HttpError(400,'Check the donor and selected outcome before saving.');
  if (outcome==='collected' && (typeof collectionDate!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(collectionDate) || !Number.isFinite(Date.parse(collectionDate)) || new Date(collectionDate).toISOString().slice(0,10)!==collectionDate)) throw new HttpError(400,'Enter a valid collection date.');
  const result=await transaction(async client=>{
    const org=await institution(client,req);
    // Request -> donor -> visit lock order also applies to confirmation and cancellation.
    const candidate=(await client.query('SELECT * FROM donor_visits WHERE id=$1 AND donor_id=$2 AND organization_id=$3',[visitId,donorId,org.id])).rows[0];
    if (!candidate) throw new HttpError(404,'Visit not found at your institution');
    const request=candidate.request_id?(await client.query('SELECT * FROM blood_requests WHERE id=$1 FOR UPDATE',[candidate.request_id])).rows[0]:null;
    const donor=await lockDonor(client,donorId);
    const visit=(await client.query('SELECT * FROM donor_visits WHERE id=$1 FOR UPDATE',[visitId])).rows[0];
    const prior=(await client.query('SELECT *,collection_date::text AS saved_date FROM donor_visit_events WHERE operation_key=$1',[key])).rows[0];
    if (prior) {
      if (prior.visit_id!==visitId || prior.status!==outcome || (outcome==='collected' && prior.saved_date!==collectionDate)) throw new HttpError(409,'This operation was already used. Refresh the donor details.');
      return {visit};
    }
    if (visit.version!==expectedVersion) throw new HttpError(409,'This visit changed. Refresh the donor details before saving.');
    if (!((visit.status==='confirmed' && ['arrived','no_show'].includes(outcome)) || (visit.status==='arrived' && ['collected','not_collected'].includes(outcome)))) throw new HttpError(409,'This outcome is not available for the current visit. Refresh the donor details.');
    if (outcome==='collected') {
      if (!donor.blood_group_verified || (request && !requestBloodGroups(request).includes(donor.blood_group))) throw new HttpError(409,'A verified matching blood group is required before recording collection.');
      const dates=(await client.query(`SELECT $1::date <= (NOW() AT TIME ZONE 'Asia/Colombo')::date AND $1::date >= ($2::timestamptz AT TIME ZONE 'Asia/Colombo')::date AS valid`,[collectionDate,visit.arrived_at])).rows[0];
      if (!dates.valid) throw new HttpError(400,'Collection date must be between arrival and today.');
      // Temporarily bypass interval enforcement in local testing, without changing
      // donation dates, profile calculations, duplicate protection or production rules.
      if (donationIntervalEnforced()) {
        const recent=await client.query(`SELECT id FROM donations WHERE donor_id=$1 AND ABS(donation_date-$2::date)<$3::integer
          UNION ALL SELECT user_id FROM donor_profiles WHERE user_id=$1 AND (last_donation_date+$3::integer>$2::date OR next_eligible_date>$2::date)`,[donorId,collectionDate,donationIntervalDays()]);
        if (recent.rowCount) throw new HttpError(409,'The recorded donation interval has not passed. Check the donor history.');
      }
      const donation=(await client.query(`INSERT INTO donations(donor_id,organization_id,request_id,confirmed_by,is_simulated,visit_id,blood_group,donation_date)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,[donorId,org.id,visit.request_id,req.user!.id,donor.is_simulated || !!request?.is_simulated,visitId,donor.blood_group,collectionDate])).rows[0];
      await client.query('UPDATE donor_profiles SET last_donation_date=$1::date,next_eligible_date=$1::date+$2::integer,updated_at=NOW() WHERE user_id=$3',[collectionDate,donationIntervalDays(),donorId]);
      await client.query("UPDATE notifications SET closed_at=NOW() WHERE donor_id=$1 AND response_status='accepted' AND closed_at IS NULL",[donorId]);
      // No inventory mutation: available stock is recorded independently in Inventory.
      if (request?.status==='Active' && request.approval_status==='Approved') {
        const units=(await client.query('SELECT SUM(units_donated)::integer AS units FROM donations WHERE request_id=$1',[request.id])).rows[0].units;
        if (units>=request.required_units) {
          await client.query("UPDATE blood_requests SET status='Fulfilled',updated_at=NOW() WHERE id=$1",[request.id]);
          await client.query('UPDATE notifications SET closed_at=NOW() WHERE request_id=$1 AND closed_at IS NULL',[request.id]);
          await client.query(`UPDATE push_delivery_jobs j SET status='cancelled',lease_until=NULL FROM notifications n WHERE j.notification_id=n.id AND n.request_id=$1 AND j.status IN ('pending','processing')`,[request.id]);
        }
      }
      await notice(client,donorId,'Donation recorded',`${org.name} has recorded your donation on ${collectionDate}. Your donation history and recorded interval have been updated.`,`donation:${donation.id}`);
      await audit(client,req,'DONATION_CONFIRMED','donation',donation.id,{donorId,visitId,requestId:visit.request_id,collectionDate});
    } else if (['not_collected','no_show'].includes(outcome)) {
      if (visit.request_id) await client.query("UPDATE notifications SET closed_at=NOW() WHERE request_id=$1 AND donor_id=$2 AND closed_at IS NULL",[visit.request_id,donorId]);
      await notice(client,donorId,'Visit updated',`${org.name} has recorded your visit as ${outcome==='no_show'?'did not attend':'donation not collected'}. No donation has been added to your history.`,`visit-outcome:${visitId}`);
    }
    const updated=(await client.query(`UPDATE donor_visits SET status=$1,version=version+1,arrived_at=CASE WHEN $1='arrived' THEN NOW() ELSE arrived_at END,updated_at=NOW() WHERE id=$2 RETURNING *`,[outcome,visitId])).rows[0];
    await client.query('INSERT INTO donor_visit_events(visit_id,status,actor_id,operation_key,collection_date) VALUES($1,$2,$3,$4,$5)',[visitId,outcome,req.user!.id,key,outcome==='collected'?collectionDate:null]);
    await audit(client,req,'DONOR_VISIT_OUTCOME','donor_visit',visitId,{donorId,outcome});
    return {visit:updated};
  });
  res.json(result);
}
