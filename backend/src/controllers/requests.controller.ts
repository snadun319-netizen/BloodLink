import { Response } from 'express';
import crypto from 'node:crypto';
import { rateLimitsEnabled } from '../config/rateLimits';
import { AuthRequest } from '../middleware/auth.middleware';
import { positiveId, text } from '../middleware/validation.middleware';
import { pool } from '../db';
import { transaction, HttpError } from '../transaction';
import { matchedRequests, lockDonor, lockRequest, assertRequestMatch, audit, requestBloodGroups, requestAcceptance } from '../services/coordination.service';

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length ? (words[0][0] + (words.length > 1 ? words.at(-1)![0] : '')).toUpperCase() : 'D';
}
const groupLabel = (group: string) => `${group} ${group.endsWith('-') ? 'Negative' : 'Positive'}`;
const distanceLabel = (distance: unknown) => distance == null ? 'Location unavailable' : `${Number(distance).toFixed(1)} km away`;
function timeAgo(value: Date): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  return minutes < 1 ? 'Just now' : minutes < 60 ? `${minutes}m ago` : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : `${Math.floor(minutes / 1440)}d ago`;
}

export async function getRequestsPageData(req: AuthRequest, res: Response) {
  const donorId = req.user!.id;
  const donor = (await pool.query('SELECT * FROM donor_profiles WHERE user_id=$1', [donorId])).rows[0];
  if (!donor) throw new HttpError(404, 'Donor profile not found');
  const candidates = await matchedRequests(donorId);
  const mission = (await pool.query(`SELECT n.request_id, n.responded_at, r.blood_group, r.blood_groups, r.required_units,
    v.status AS visit_status,
    o.name, o.department, o.contact_phone, o.address, o.latitude, o.longitude FROM notifications n
    JOIN blood_requests r ON r.id = n.request_id JOIN organizations o ON o.id = r.organization_id
    LEFT JOIN donor_visits v ON v.request_id=n.request_id AND v.donor_id=n.donor_id
    WHERE n.donor_id = $1 AND n.response_status = 'accepted' AND n.closed_at IS NULL
      AND r.status = 'Active' AND (r.expires_at IS NULL OR r.expires_at>NOW()) AND r.approval_status = 'Approved' AND o.is_active AND o.verification_status = 'approved' LIMIT 1`, [donorId])).rows[0];
  const alerts = candidates.filter(row => !['accepted', 'declined'].includes(row.response_status)).map(row => ({
    ...requestAcceptance(row),
    id: String(row.id), hospitalName: row.hospital_name, distance: distanceLabel(row.distance_km),
    timeAgo: timeAgo(row.created_at), bloodGroup: groupLabel(donor.blood_group), bloodGroups: requestBloodGroups(row), unitsNeeded: row.required_units,
    isUrgent: row.priority !== 'Normal', type: row.priority === 'Normal' ? 'standard' : 'urgent',
    requirementLabel: `${requestBloodGroups(row).join(', ')} · ${row.required_units} total units needed`,
    address: row.address || 'Address unavailable', contactNumber: row.contact_phone || '',
    patientCase: 'Institution blood donation request', department: row.department,
    status: row.status, expiresAt: row.expires_at, collectedUnits: row.collected_units,
    location: row.institution_latitude != null && row.institution_longitude != null
      ? { latitude: Number(row.institution_latitude), longitude: Number(row.institution_longitude) } : null,
    verifiedInstitution: true, acceptedDonors: row.accepted_donors, priority: row.priority,
  }));
  const unread = (await pool.query(`SELECT COUNT(*)::integer AS count FROM notifications n
    LEFT JOIN blood_requests r ON r.id = n.request_id WHERE n.donor_id = $1 AND n.read_at IS NULL AND n.dismissed_at IS NULL
    AND (n.request_id IS NULL OR r.approval_status = 'Approved')`, [donorId])).rows[0].count;
  let emptyState: { title:string;message:string;action?:'profile'|'active' } | null = null;
  if (!alerts.length) {
    if (mission) emptyState={title:'You have an active request',message:'Open the Active tab to view your accepted request. You can have one active request at a time.',action:'active'};
    else if (!donor.blood_group_verified) emptyState={title:'Verify your blood group',message:'Submit a blood-group document in Profile. Requests appear after verification and when your other matching details are complete.',action:'profile'};
    else if (donor.consent_status!=='granted' || !donor.consent_recorded_at) emptyState={title:'Enable request alerts in Profile',message:'Turn on availability in Profile to consent to matched request alerts. Existing notifications are separate from available blood requests.',action:'profile'};
    else if (!donor.is_available) emptyState={title:'Request alerts are paused',message:'Turn on availability in Profile when you want to receive matched requests.',action:'profile'};
    else if (!donor.availability_updated_at || new Date(donor.availability_updated_at).getTime()<Date.now()-30*86400000 || new Date(donor.availability_updated_at).getTime()>Date.now()) emptyState={title:'Renew your availability',message:'Update your availability in Profile. Matching uses availability confirmed within the last 30 days.',action:'profile'};
    else if (donor.latitude==null || donor.longitude==null) emptyState={title:'Set your matching location',message:'Add a matching location in Profile so nearby requests can be shown.',action:'profile'};
    else emptyState={
      title:`No ${donor.blood_group} requests available`,
      message:`Your registered blood group is ${donor.blood_group}. Requests must match this blood group and be within the blood bank's selected distance. Being registered in the same district alone does not make a request match. Pull down to refresh.`,
    };
  }
  res.json({ donorInitials: initials(donor.full_name || ''), donorName: donor.full_name || 'Donor',
    // Legacy field remains compatible, but request badges always count actionable cards.
    unreadAlertsCount: alerts.length, availableAlertsCount: alerts.length, unreadNotificationsCount: unread,
    activeCount: mission ? 1 : 0, alerts, emptyState,
    activeMission: mission ? {
      id: String(mission.request_id), hospitalName: mission.name, unitDepartment: mission.department || '',
      address: mission.address || '',
      location: mission.latitude != null && mission.longitude != null ? { latitude: Number(mission.latitude), longitude: Number(mission.longitude) } : null,
      bloodGroup: groupLabel(donor.blood_group), bloodGroups: requestBloodGroups(mission), unitsNeeded: mission.required_units,
      estimatedArrival: 'Contact the institution', status: mission.visit_status==='arrived' ? 'At blood bank' : mission.visit_status==='confirmed' ? 'Confirmed by blood bank' : 'En Route', coordinatorName: 'Donation coordinator',
      coordinatorPhone: mission.contact_phone || '',
      // Display reference only; it never authorizes donation confirmation.
      fastPassToken: `#BL-${mission.request_id}`,
      steps: [
        { id: 'step-1', title: 'Accepted Request', time: new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Colombo', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(mission.responded_at)), status: 'completed' },
        { id: 'step-2', title: mission.visit_status ? 'Attendance confirmed by blood bank' : 'En Route to Hospital', status: mission.visit_status ? 'completed' : 'in_progress', badgeText: mission.visit_status ? 'Confirmed' : 'In Progress' },
        { id: 'step-3', title: mission.visit_status==='arrived' ? 'Arrived · Assessment pending' : 'Show your Donor ID on arrival', status: mission.visit_status==='arrived' ? 'in_progress' : 'upcoming', badgeText: mission.visit_status==='arrived' ? 'At blood bank' : 'Upcoming' },
      ],
    } : null,
  });
}

export async function respondToAlert(req: AuthRequest, res: Response) {
  const requestId = positiveId(req.params.id), donorId = req.user!.id;
  const input = req.body.status;
  if (!['accepted', 'en_route', 'declined'].includes(input)) throw new HttpError(400, 'Status must be accepted, en_route or declined');
  const status = input === 'en_route' ? 'accepted' : input;
  await transaction(async client => {
    const request = await lockRequest(client, requestId);
    if (request.status !== 'Active') throw new HttpError(409, 'Blood request is closed');
    if (request.approval_status !== 'Approved') throw new HttpError(409, 'Blood request is awaiting approval or has been rejected');
    await lockDonor(client, donorId);
    const existing = (await client.query('SELECT * FROM notifications WHERE request_id = $1 AND donor_id = $2', [requestId, donorId])).rows[0];
    if (existing?.closed_at) throw new HttpError(409, 'This mission is already closed');
    if (status==='declined') await cancelVisit(client,req,requestId);
    if (status === 'accepted') {
      await assertRequestMatch(client, donorId, requestId);
      // Hidden missions must not strand a donor after their institution loses access.
      // The donor lock also serializes concurrent acceptance of different requests.
      await client.query(`UPDATE notifications n SET closed_at = NOW()
        FROM blood_requests r JOIN organizations o ON o.id = r.organization_id
        WHERE n.request_id = r.id AND n.donor_id = $1 AND n.request_id <> $2
          AND n.response_status = 'accepted' AND n.closed_at IS NULL
          AND (r.status <> 'Active' OR r.approval_status <> 'Approved' OR r.expires_at<=NOW()
            OR NOT o.is_active OR o.verification_status <> 'approved')`, [donorId, requestId]);
      if ((await client.query(`SELECT id FROM notifications WHERE donor_id = $1 AND request_id <> $2
        AND response_status = 'accepted' AND closed_at IS NULL`, [donorId, requestId])).rowCount) throw new HttpError(409, 'You already have an active mission');
    } else if (!existing) await assertRequestMatch(client, donorId, requestId);
    await client.query(`INSERT INTO notifications(request_id, donor_id, title, message, response_status, responded_at, read_at)
      VALUES ($1, $2, 'Blood donation request', 'Donor response recorded', $3, NOW(), NOW())
      ON CONFLICT (request_id, donor_id) DO UPDATE SET response_status = $3, responded_at = NOW(), read_at = NOW()`, [requestId, donorId, status]);
    if (status==='declined') await client.query(`UPDATE notifications SET closed_at=NOW() WHERE request_id=$1 AND donor_id=$2
      AND EXISTS(SELECT 1 FROM donor_visits WHERE request_id=$1 AND donor_id=$2 AND status='cancelled')`,[requestId,donorId]);
    await audit(client, req, 'DONOR_REQUEST_RESPOND', 'blood_request', requestId, { responseStatus: status });
  });
  res.json({ success: true, message: status === 'accepted' ? 'The institution can now see your response.' : 'Request declined.', requestId: String(requestId), status });
}

export async function notifyCoordinator(req: AuthRequest, res: Response) {
  const requestId = positiveId(req.params.id), reason = text(req.body.reason, 'reason', 2000);
  await transaction(async client => {
    const request = await lockRequest(client, requestId);
    if (request.status !== 'Active') throw new HttpError(409, 'Blood request is closed');
    await lockDonor(client, req.user!.id);
    const response = await client.query(`SELECT id FROM notifications WHERE request_id = $1 AND donor_id = $2
      AND response_status = 'accepted' AND closed_at IS NULL`, [requestId, req.user!.id]);
    if (!response.rowCount) throw new HttpError(404, 'Active mission not found');
    const recent = await client.query(`SELECT id FROM coordinator_messages WHERE request_id = $1 AND donor_id = $2
      AND created_at > NOW() - INTERVAL '30 seconds'`, [requestId, req.user!.id]);
    if (rateLimitsEnabled() && recent.rowCount) throw new HttpError(429, 'Wait before sending another update');
    await client.query('INSERT INTO coordinator_messages(request_id, donor_id, message) VALUES ($1, $2, $3)', [requestId, req.user!.id, reason]);
    await audit(client, req, 'DONOR_COORDINATOR_NOTIFIED', 'blood_request', requestId);
  });
  res.json({ success: true, message: 'Your update is available to the institution coordinator.', missionId: String(requestId) });
}

export async function cancelMission(req: AuthRequest, res: Response) {
  const requestId = positiveId(req.params.id);
  await transaction(async client => {
    const request = (await client.query('SELECT id FROM blood_requests WHERE id=$1 FOR UPDATE',[requestId])).rows[0];
    if (!request) throw new HttpError(404, 'Blood request not found');
    await lockDonor(client, req.user!.id);
    await cancelVisit(client,req,requestId);
    const changed = await client.query(`UPDATE notifications SET response_status = 'declined', responded_at = NOW(), read_at = NOW(), closed_at=NOW()
      WHERE request_id = $1 AND donor_id = $2 AND response_status = 'accepted' AND closed_at IS NULL RETURNING id`, [requestId, req.user!.id]);
    if (!changed.rowCount) throw new HttpError(404, 'Active mission not found');
    await audit(client, req, 'DONOR_MISSION_CANCELLED', 'blood_request', requestId);
  });
  res.json({ success: true, message: 'Active mission cancelled.' });
}

async function cancelVisit(client: import('pg').PoolClient, req: AuthRequest, requestId: number) {
  const visit=(await client.query('SELECT * FROM donor_visits WHERE request_id=$1 AND donor_id=$2 FOR UPDATE',[requestId,req.user!.id])).rows[0];
  if (visit?.status==='arrived') throw new HttpError(409,'You have checked in. Please ask the blood bank to record your visit outcome.');
  if (visit?.status==='confirmed') {
    await client.query("UPDATE donor_visits SET status='cancelled',version=version+1,updated_at=NOW() WHERE id=$1",[visit.id]);
    await client.query("INSERT INTO donor_visit_events(visit_id,status,actor_id,operation_key) VALUES($1,'cancelled',$2,$3)",[visit.id,req.user!.id,crypto.randomUUID()]);
    await audit(client,req,'DONOR_VISIT_CANCELLED','donor_visit',visit.id);
  }
}
