import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { Pool } from 'pg';
import * as OTPAuth from 'otpauth';
import dotenv from 'dotenv';

dotenv.config();
const configured = process.env.TEST_DATABASE_URL || process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
if (!configured) throw new Error('Set TEST_DATABASE_URL to a PostgreSQL account with CREATEDB permission');
const url = new URL(configured);
if (!process.env.TEST_DATABASE_URL && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('Remote tests require explicit TEST_DATABASE_URL');
const databaseName = 'bloodlink_matching_' + crypto.randomBytes(8).toString('hex');
const admin = new Pool({ connectionString: configured,connectionTimeoutMillis: 5000 });
let created = false, db: Pool | undefined, server: http.Server | undefined;
const bankFixtures = [
  ['Ratnapura','Ratnapura',6.836,87.984673],
  ['Balangoda','Ratnapura',6.653,80.702],
  ['Colombo','Colombo',6.9027,79.8612],
  ['Kandy','Kandy',7.2906,80.6337],
  ['Galle','Galle',6.0329,80.2168],
  ['Jaffna','Jaffna',9.6615,80.0255],
] as const;

async function main() {
  await admin.query(`CREATE DATABASE "${databaseName}"`); created = true;
  url.pathname = '/' + databaseName;
  process.env.DATABASE_URL = url.toString();
  process.env.NODE_ENV = 'development';
  process.env.ENFORCE_DONATION_INTERVAL = 'true';
  process.env.SEED_DEMO_DATA = 'false';
  process.env.TEST_DONOR_PASSWORD = 'MatchingTest123!';
  process.env.RATE_LIMIT_STORE = 'memory';
  process.env.PUSH_TRANSPORT = 'disabled';
  process.env.EMAIL_TRANSPORT = 'console';
  process.env.JWT_ACCESS_SECRET = crypto.randomBytes(48).toString('hex');
  process.env.JWT_REFRESH_SECRET = crypto.randomBytes(48).toString('hex');
  db = (await import('./db')).pool;
  const { runMigrations } = await import('./migrate');
  const { transaction } = await import('./transaction');
  const { seedDonors } = await import('./seedDonors');
  const { BLOOD_GROUPS } = await import('./middleware/validation.middleware');
  const { dispatchMatches,matchedRequests,assertRequestMatch,requestCoverage,lockRequest } = await import('./services/coordination.service');
  await runMigrations(true);
  await runMigrations();
  for (const [city,district,latitude,longitude] of bankFixtures) {
    await db.query(`INSERT INTO organizations(name,type,district,latitude,longitude,verification_status)
      VALUES($1,'bloodbank',$2,$3,$4,'approved')`,[`${city} Regional Blood Bank`,district,latitude,longitude]);
  }
  const legacy = (await db.query("INSERT INTO users(email,password_hash,role) VALUES('existing.test@example.com','preserved-test-hash','donor') RETURNING id")).rows[0];
  await db.query("INSERT INTO donor_profiles(user_id,full_name,blood_group,district,is_simulated) VALUES($1,'Test Donor 1','O+','Ratnapura',true)",[legacy.id]);
  const real = (await db.query("INSERT INTO users(email,password_hash,role) VALUES('untouched@example.com','untouched-hash','donor') RETURNING id")).rows[0];
  await db.query("INSERT INTO donor_profiles(user_id,full_name,district) VALUES($1,'Untouched Donor','Jaffna')",[real.id]);
  const realBefore = (await db.query('SELECT * FROM donor_profiles WHERE user_id=$1',[real.id])).rows;
  const seeded = await seedDonors();
  assert.equal(seeded.created,84);
  assert.equal(seeded.enriched,1);
  assert.equal(seeded.correctedBanks,1);
  assert.deepEqual((await db.query('SELECT * FROM donor_profiles WHERE user_id=$1',[real.id])).rows,realBefore);
  assert.equal((await db.query('SELECT password_hash FROM users WHERE id=$1',[legacy.id])).rows[0].password_hash,'preserved-test-hash');
  const incomplete = (await db.query(`SELECT user_id FROM donor_profiles WHERE is_simulated AND
    (full_name IS NULL OR nic IS NULL OR phone IS NULL OR date_of_birth IS NULL OR address IS NULL OR city IS NULL
      OR province IS NULL OR district IS NULL OR latitude IS NULL OR longitude IS NULL)`)).rows;
  assert.equal(incomplete.length,0);
  const snapshot = (await db.query('SELECT * FROM donor_profiles ORDER BY id')).rows;
  assert.equal((await seedDonors()).created,0);
  assert.deepEqual((await db.query('SELECT * FROM donor_profiles ORDER BY id')).rows,snapshot);
  process.env.NODE_ENV = 'production';
  await assert.rejects(()=>seedDonors(),/only in development/);
  process.env.NODE_ENV = 'development';
  console.log('PASS: complete fixtures, preserved existing credentials and real profiles, repeatability and development guard');
  await db.query('UPDATE donor_profiles SET home_location_confirmed_at=NOW() WHERE is_simulated');

  const banks = (await db.query("SELECT * FROM organizations WHERE type='bloodbank' ORDER BY id")).rows;
  const donors = (await db.query("SELECT u.id,u.email,u.status,dp.* FROM users u JOIN donor_profiles dp ON dp.user_id=u.id WHERE dp.is_simulated")).rows;
  const donorFor = (bank: any,key: string) => donors.find(d => d.email===`qa.bank.${bank.id}.${key}@example.com`)!;
  const requests = new Map<string,number>();
  for (const bank of banks) {
    for (const group of BLOOD_GROUPS) {
      const request: { id: number } = (await db.query(`INSERT INTO blood_requests(organization_id,blood_group,required_units,priority,radius_km,status,approval_status,is_simulated,expires_at)
        VALUES($1,$2,2,'Emergency',20,'Active','Approved',true,NOW()+INTERVAL '1 day') RETURNING id`,[bank.id,group])).rows[0];
      requests.set(`${bank.id}:${group}`,request.id);
      await transaction(client=>dispatchMatches(client,request.id));
      const key = 'eligible.' + group.replace('+','pos').replace('-','neg').toLowerCase();
      const local = donorFor(bank,key);
      const notified: number[] = (await db.query('SELECT donor_id FROM notifications WHERE request_id=$1',[request.id])).rows.map(row=>row.donor_id);
      assert.ok(notified.includes(local.user_id),`${bank.name} ${group} reaches a local eligible donor`);
      assert.ok((await matchedRequests(String(local.user_id))).some(row=>row.id===request.id));
      for (const other of banks.filter(other=>other.id!==bank.id)) {
        const remote = donorFor(other,key);
        assert.ok(!notified.includes(remote.user_id),`${bank.name} excludes donor near ${other.name}`);
        assert.ok(!(await matchedRequests(String(remote.user_id))).some(row=>row.id===request.id));
      }
    }
    const requestId = requests.get(`${bank.id}:O+`)!;
    for (const scenario of ['unavailable','suspended','unverified','recent','stale','withdrawn']) {
      const donor = donorFor(bank,scenario);
      assert.equal((await db.query('SELECT id FROM notifications WHERE request_id=$1 AND donor_id=$2',[requestId,donor.user_id])).rowCount,0,scenario);
      const visible=await matchedRequests(String(donor.user_id));
      if (scenario==='recent') {
        assert.ok(visible.some(row=>row.id===requestId && row.interval_passed===false),'Recent donors can browse matching requests');
      } else assert.equal(visible.length,0,scenario);
    }
  }
  assert.equal((await db.query('SELECT COUNT(*)::integer AS n FROM push_delivery_jobs')).rows[0].n,0);
  console.log('PASS: matching groups and location preserved; recent donors can browse without receiving an eligibility notification');

  const ratnapura = banks[0],jaffna = banks[5];
  const local = donorFor(ratnapura,'eligible.opos'),remote = donorFor(jaffna,'eligible.opos');
  const requestId = requests.get(`${ratnapura.id}:O+`)!;
  await transaction(client=>assertRequestMatch(client,String(local.user_id),requestId));
  await assert.rejects(()=>transaction(client=>assertRequestMatch(client,String(remote.user_id),requestId)),/matching blood group, location/);
  const original = (await db.query('SELECT * FROM donor_profiles WHERE user_id=$1',[local.user_id])).rows[0];
  // A nearby boundary probe (about 1–3 km) isolates radius from district labels.
  await db.query('UPDATE blood_requests SET radius_km=0.01 WHERE id=$1',[requestId]);
  assert.ok(!(await matchedRequests(String(local.user_id))).some(row=>row.id===requestId));
  await db.query('UPDATE blood_requests SET radius_km=20 WHERE id=$1',[requestId]);
  await db.query("UPDATE donor_profiles SET district='Jaffna' WHERE user_id=$1",[local.user_id]);
  assert.ok((await matchedRequests(String(local.user_id))).some(row=>row.id===requestId),'coordinates, not district text, determine reach');
  await db.query('UPDATE donor_profiles SET latitude=NULL,longitude=NULL WHERE user_id=$1',[local.user_id]);
  assert.ok(!(await matchedRequests(String(local.user_id))).some(row=>row.id===requestId));
  await db.query('UPDATE donor_profiles SET district=$2,latitude=$3,longitude=$4 WHERE user_id=$1',[local.user_id,original.district,original.latitude,original.longitude]);
  await db.query("UPDATE blood_requests SET approval_status='Pending' WHERE id=$1",[requestId]);
  assert.ok(!(await matchedRequests(String(local.user_id))).some(row=>row.id===requestId));
  assert.equal(await transaction(client=>dispatchMatches(client,requestId)),0);
  await db.query("UPDATE blood_requests SET approval_status='Approved',expires_at=NOW()-INTERVAL '1 second' WHERE id=$1",[requestId]);
  assert.ok(!(await matchedRequests(String(local.user_id))).some(row=>row.id===requestId));
  await db.query("UPDATE blood_requests SET expires_at=NOW()+INTERVAL '1 day' WHERE id=$1",[requestId]);
  const coverage = await requestCoverage(requestId);
  assert.equal(coverage.bands[0].candidates,2,'only the local eligible O+ fixture and enriched legacy donor are within 10 km');
  console.log('PASS: radius, missing coordinates, district independence, approval, expiry and coverage');

  const { createApp } = await import('./app');
  server = http.createServer(createApp());
  await new Promise<void>(resolve=>server!.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const limiters=await import('./middleware/rateLimiter.middleware');
  async function api(endpoint: string,body?: object,token?: string,method?: string) {
    // This long disposable workflow tests business behavior, not shared-IP throttling.
    for (const limiter of Object.values(limiters)) limiter.resetKey('127.0.0.1');
    const response = await fetch(base+endpoint,{ method: method || (body?'POST':'GET'),
      headers: { 'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{}) },
      ...(body?{body:JSON.stringify(body)}:{}) });
    return { status: response.status,data: await response.json() as any };
  }
  async function login(email: string) {
    const response = await api('/api/auth/login',{email,password:process.env.TEST_DONOR_PASSWORD});
    assert.equal(response.status,200);
    if (response.data.mfaRequired && response.data.manualKey) {
      const code = new OTPAuth.TOTP({
        issuer: 'BloodLink', label: email, algorithm: 'SHA1', digits: 6, period: 30,
        secret: OTPAuth.Secret.fromBase32(response.data.manualKey),
      }).generate();
      const verified = await api('/api/auth/mfa/verify-enrollment', { challengeToken: response.data.challengeToken, code });
      assert.equal(verified.status, 200);
      return verified.data.accessToken as string;
    }
    return response.data.accessToken as string;
  }
  const localToken = await login(local.email),remoteToken = await login(remote.email);
  const gpsPath='/api/donors/me/current-location';
  const fix={consented:true,latitude:6.903,longitude:79.8612,accuracy:10,observedAt:new Date().toISOString()};
  assert.equal((await api(gpsPath,fix,undefined,'PATCH')).status,401);
  assert.equal((await api(gpsPath,{...fix,donorId:remote.user_id},localToken,'PATCH')).status,400);
  for (const invalid of [{accuracy:500},{latitude:91},{observedAt:new Date(Date.now()-60000).toISOString()}]) {
    assert.equal((await api(gpsPath,{...fix,...invalid},localToken,'PATCH')).status,400);
  }
  assert.equal((await api(gpsPath,fix,localToken,'PATCH')).status,200);
  const locationStatus=(await api(gpsPath,undefined,localToken)).data;
  assert.equal(locationStatus.consented,true);
  assert.equal(locationStatus.latitude,undefined);
  assert.equal((await db.query('SELECT * FROM donor_current_locations WHERE donor_id=$1',[remote.user_id])).rowCount,0);
  assert.equal((await api(gpsPath,{consented:false},localToken,'PATCH')).status,200);
  assert.equal((await db.query('SELECT location FROM donor_current_locations WHERE donor_id=$1',[local.user_id])).rows[0].location,null);
  console.log('PASS: authenticated self-only current location, invalid/stale/inaccurate fix rejection, private status and withdrawal clearing');
  // Exercise the exact staff submission -> super admin review -> donor surfaces flow.
  const passwordHash = (await db.query('SELECT password_hash FROM users WHERE id=$1',[local.user_id])).rows[0].password_hash;
  await db.query(`INSERT INTO users(email,password_hash,role,organization_id,is_bank_account)
    VALUES('flow.bank@example.com',$1,'bloodbank_staff',$2,true),('flow.admin@example.com',$1,'admin',NULL,false)`,[passwordHash,ratnapura.id]);
  const bankToken = await login('flow.bank@example.com'),adminToken = await login('flow.admin@example.com');
  const recipient = donorFor(ratnapura,'eligible.bpos'),recipientToken = await login(recipient.email);
  const submitted = await api('/api/requests',{bloodGroup:'B+',requiredUnits:3,priority:'Emergency',radiusKm:7},bankToken);
  assert.equal(submitted.status,201);
  const submittedId = String(submitted.data.request.id);
  assert.equal(submitted.data.request.approval_status,'Pending');
  assert.ok(!(await api('/api/requests/me',undefined,recipientToken)).data.alerts.some((r:any)=>r.id===submittedId));
  assert.ok(!(await api('/api/notifications',undefined,recipientToken)).data.some((n:any)=>n.requestId===submittedId));
  const approved = await api(`/api/admin/blood-requests/${submittedId}/review`,{decision:'Approved'},adminToken,'PATCH');
  assert.equal(approved.status,200); assert.ok(approved.data.matchedDonors>0);
  const delivered = (await api('/api/requests/me',undefined,recipientToken)).data;
  const detail = delivered.alerts.find((r:any)=>r.id===submittedId);
  assert.equal(detail.priority,'Emergency');
  assert.equal(detail.collectedUnits,0);
  assert.equal(detail.status,'Active');
  const sitePin = (await db.query('SELECT o.latitude,o.longitude FROM organizations o JOIN blood_requests r ON r.organization_id=o.id WHERE r.id=$1',[submittedId])).rows[0];
  assert.deepEqual(detail.location,{latitude:Number(sitePin.latitude),longitude:Number(sitePin.longitude)});
  assert.equal(delivered.availableAlertsCount,delivered.alerts.length);
  assert.equal((await api('/api/donors/home',undefined,recipientToken)).data.emergencyMatch.requestId,submittedId);
  const inbox = (await api('/api/notifications',undefined,recipientToken)).data;
  const notice = inbox.find((n:any)=>n.requestId===submittedId);
  assert.ok(notice && !notice.isRead && notice.kind==='critical_need');
  assert.equal((await api(`/api/notifications/${notice.id}/read`,{},recipientToken,'PATCH')).status,200);
  assert.ok((await api('/api/notifications',undefined,recipientToken)).data.find((n:any)=>n.id===notice.id).isRead);
  assert.ok(!(await api('/api/requests/me',undefined,localToken)).data.alerts.some((r:any)=>r.id===submittedId),'Different blood group is excluded, even near the same bank');
  // Reproduce the reported O+ donor / nearby O- emergency case without changing
  // any real donor or live request data.
  const explanationToken = localToken;
  const explanationRequest = requestId;
  await db.query("UPDATE blood_requests SET status='Cancelled' WHERE id=$1",[explanationRequest]);
  const explained = (await api('/api/requests/me',undefined,explanationToken)).data;
  assert.equal(explained.alerts.length,0);
  assert.equal(explained.emptyState.title,'No O+ requests available');
  assert.ok(explained.emptyState.message.includes('registered blood group is O+'));
  assert.ok(explained.emptyState.message.includes('same district alone'));
  await db.query("UPDATE blood_requests SET status='Active' WHERE id=$1",[explanationRequest]);
  const noDonations = (await api('/api/donors/me/donations',undefined,recipientToken)).data;
  assert.equal(noDonations.summary.totalDonations,0); assert.deepEqual(noDonations.records,[]);
  assert.equal((await api('/api/donors/home',undefined,recipientToken)).data.donor.totalDonations,0);
  assert.equal((await api(`/api/requests/${submittedId}/respond`,{status:'accepted'},recipientToken)).status,200);
  assert.equal((await api('/api/requests/me',undefined,recipientToken)).data.activeMission.id,submittedId);
  assert.equal((await api('/api/donors/me/donations',undefined,recipientToken)).data.summary.totalDonations,0,'Accepting is not a recorded donation');
  // Attendance never records a donation; clinical collection is a separate visit outcome.
  async function collect(request: string, donor: number, token: string) {
    const confirmed=await api(`/api/requests/${request}/attendance`,{donorId:donor},bankToken);
    assert.equal(confirmed.status,200,JSON.stringify(confirmed.data));
    let visit=confirmed.data.visit;
    assert.equal((await api(`/api/requests/${request}/attendance`,{donorId:donor},bankToken)).data.visit.id,visit.id);
    const attendanceInbox=(await api('/api/notifications',undefined,token)).data;
    assert.equal(attendanceInbox.filter((n:any)=>n.title==='Attendance confirmed').length,1);
    assert.equal((await api('/api/requests/me',undefined,token)).data.activeMission.status,'Confirmed by blood bank');
    const path=`/api/institution/donors/${donor}/visits/${visit.id}/outcome`;
    const today=(await api(`/api/institution/donors/${donor}`,undefined,bankToken)).data.today;
    const bad=await api(path,{outcome:'collected',expectedVersion:visit.version,identityConfirmed:true,operationKey:crypto.randomUUID(),collectionDate:today},bankToken);
    assert.equal(bad.status,409,'Collection requires arrival first');
    const arrived=await api(path,{outcome:'arrived',expectedVersion:visit.version,identityConfirmed:true,operationKey:crypto.randomUUID()},bankToken);
    assert.equal(arrived.status,200,JSON.stringify(arrived.data));visit=arrived.data.visit;
    assert.equal((await api(`/api/requests/mission/${request}/cancel`,{},token)).status,409,'Checked-in donor asks staff to close visit');
    const body={outcome:'collected',expectedVersion:visit.version,identityConfirmed:true,operationKey:crypto.randomUUID(),collectionDate:today};
    assert.equal((await api(path,{...body,collectionDate:'2099-01-01'},bankToken)).status,400);
    assert.equal((await api(path,{...body,collectionDate:'2026-02-30'},bankToken)).status,400);
    const done=await api(path,body,bankToken);assert.equal(done.status,200,JSON.stringify(done.data));
    assert.equal((await api(path,body,bankToken)).status,200,'Duplicate save returns original outcome');
    assert.equal((await api(path,{...body,operationKey:crypto.randomUUID()},bankToken)).status,409,'Stale staff form cannot repeat collection');
    assert.equal((await db!.query('SELECT count(*)::integer AS n FROM donations WHERE visit_id=$1',[visit.id])).rows[0].n,1);
  }
  assert.equal((await api(`/api/requests/${submittedId}/donations`,{donorId:recipient.user_id},bankToken)).status,409,'Legacy collection action is disabled');
  await db.query("INSERT INTO blood_stocks(organization_id,blood_group,available_units,status) VALUES ($1,'B+',7,'Low'),($1,'O+',7,'Low'),($1,'O-',7,'Low') ON CONFLICT DO NOTHING",[ratnapura.id]);
  const baselineStock=(await db.query('SELECT available_units FROM blood_stocks WHERE organization_id=$1 AND blood_group=$2',[ratnapura.id,'B+'])).rows[0].available_units;
  const baselineProfile=(await api('/api/donors/me',undefined,recipientToken)).data;
  assert.equal(baselineProfile.id,String(recipient.user_id));
  const attendance=await api(`/api/requests/${submittedId}/attendance`,{donorId:recipient.user_id},bankToken);
  assert.equal(attendance.status,200);
  assert.equal((await api('/api/donors/me/donations',undefined,recipientToken)).data.summary.totalDonations,0);
  assert.equal((await api('/api/donors/me',undefined,recipientToken)).data.nextEligibleDate,baselineProfile.nextEligibleDate);
  assert.equal((await db.query('SELECT available_units FROM blood_stocks WHERE organization_id=$1 AND blood_group=$2',[ratnapura.id,'B+'])).rows[0].available_units,baselineStock);
  const lookup=await api('/api/institution/donors/lookup',{type:'id',value:String(recipient.user_id)},bankToken);
  assert.equal(lookup.status,200);assert.equal(lookup.data.donor.id,recipient.user_id);
  const nic=(await db.query('SELECT nic FROM donor_profiles WHERE user_id=$1',[recipient.user_id])).rows[0].nic;
  const nicLookup=await api('/api/institution/donors/lookup',{type:'nic',value:nic},bankToken);
  assert.equal(nicLookup.status,200);assert.equal(nicLookup.data.donor.id,recipient.user_id);
  assert.ok(!JSON.stringify(nicLookup.data).includes(nic),'NIC stays masked in lookup result');
  assert.equal((await api('/api/institution/donors/lookup',{type:'nic',value:nic.slice(0,4)},bankToken)).status,400);
  await collect(submittedId,recipient.user_id,recipientToken);
  assert.equal((await db.query('SELECT available_units FROM blood_stocks WHERE organization_id=$1 AND blood_group=$2',[ratnapura.id,'B+'])).rows[0].available_units,baselineStock,'Completed collection also leaves available inventory unchanged');
  const recorded = (await api('/api/donors/me/donations',undefined,recipientToken)).data;
  assert.equal(recorded.summary.totalDonations,1); assert.equal(recorded.records.length,1);
  assert.equal(recorded.records[0].hospitalName,ratnapura.name);
  assert.equal((await api('/api/donors/home',undefined,recipientToken)).data.donor.totalDonations,1);
  console.log('PASS: pending requests hidden; admin approval reaches request feed, emergency home and inbox; read state persists; blood groups isolated; only confirmed donations count');
  const profile = await api('/api/donors/me',undefined,localToken);
  assert.ok(profile.data.address && profile.data.city && profile.data.province && profile.data.isSimulated);
  assert.ok((await api('/api/donors/requests',undefined,localToken)).data.requests.some((r:any)=>r.id===String(requestId)));
  assert.ok(!(await api('/api/donors/requests',undefined,remoteToken)).data.requests.some((r:any)=>r.id===String(requestId)));
  assert.ok(!(await api('/api/notifications',undefined,remoteToken)).data.some((n:any)=>n.requestId===String(requestId)));
  assert.equal((await api(`/api/requests/${requestId}/respond`,{status:'accepted'},remoteToken)).status,409);
  assert.equal((await api(`/api/requests/${requestId}/respond`,{status:'accepted'},localToken)).status,200);
  const mission = (await api('/api/requests/me',undefined,localToken)).data.activeMission;
  assert.deepEqual(mission.location,{latitude:Number(ratnapura.latitude),longitude:Number(ratnapura.longitude)},'Directions use the accepted request bank coordinates');
  const unavailable = donorFor(ratnapura,'unavailable');
  const unavailableToken = await login(unavailable.email);
  assert.equal((await api('/api/donors/me/availability',{isAvailable:true},unavailableToken,'PATCH')).status,200);
  const { createEligibilityReminders } = await import('./services/notifications.service');
  await createEligibilityReminders();
  assert.ok((await api('/api/notifications',undefined,unavailableToken)).data.some((n:any)=>n.requestId===String(requestId)),'Newly available donors receive already-approved requests');
  const countBefore = (await db.query('SELECT count(*)::integer AS n FROM notifications WHERE donor_id=$1 AND request_id=$2',[unavailable.user_id,requestId])).rows[0].n;
  await createEligibilityReminders();
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM notifications WHERE donor_id=$1 AND request_id=$2',[unavailable.user_id,requestId])).rows[0].n,countBefore,'Reconciliation does not duplicate notifications');
  assert.equal((await api('/api/donors/me/availability',{isAvailable:false},unavailableToken,'PATCH')).status,200);
  assert.equal((await api('/api/donors/requests',undefined,unavailableToken)).data.requests.length,0);
  assert.equal((await api(`/api/requests/${requestId}/respond`,{status:'accepted'},unavailableToken)).status,409);
  assert.equal((await api('/api/auth/login',{email:donorFor(ratnapura,'suspended').email,password:process.env.TEST_DONOR_PASSWORD})).status,403);
  console.log('PASS: HTTP login, profile details, local request visibility, distant inbox exclusion, local acceptance, distant/unavailable rejection and suspended login');
  assert.equal((await api(`/api/requests/mission/${requestId}/cancel`,{},localToken)).status,200);
  const negativeDonor = donorFor(ratnapura,'eligible.oneg'),negativeToken = await login(negativeDonor.email);
  const otherGroupToken = await login(donorFor(ratnapura,'eligible.abpos').email);
  for (const invalid of [[],['O+','O+'],['Unknown'],null,'O+',Array(9).fill('O+')]) {
    assert.equal((await api('/api/requests',{bloodGroups:invalid,requiredUnits:2},bankToken)).status,400);
  }
  const multi = await api('/api/requests',{bloodGroups:['O+','O-'],requiredUnits:2,priority:'Emergency',radiusKm:7},bankToken);
  assert.equal(multi.status,201); assert.deepEqual(multi.data.request.blood_groups,['O+','O-']);
  const multiId = String(multi.data.request.id);
  for (const token of [localToken,negativeToken]) assert.ok(!(await api('/api/requests/me',undefined,token)).data.alerts.some((r:any)=>r.id===multiId));
  assert.equal((await api(`/api/admin/blood-requests/${multiId}/review`,{decision:'Approved'},adminToken,'PATCH')).status,200);
  for (const token of [localToken,negativeToken]) {
    const feed = (await api('/api/requests/me',undefined,token)).data;
    assert.deepEqual(feed.alerts.find((r:any)=>r.id===multiId).bloodGroups,['O+','O-']);
    assert.equal((await api('/api/donors/home',undefined,token)).data.emergencyMatch.requestId,multiId);
    assert.equal((await api('/api/notifications',undefined,token)).data.filter((n:any)=>n.requestId===multiId).length,1);
  }
  assert.ok(!(await api('/api/requests/me',undefined,otherGroupToken)).data.alerts.some((r:any)=>r.id===multiId));
  assert.ok(!(await api('/api/requests/me',undefined,remoteToken)).data.alerts.some((r:any)=>r.id===multiId));
  const stockBefore = (await db.query("SELECT blood_group,available_units FROM blood_stocks WHERE organization_id=$1 AND blood_group IN ('O+','O-')",[ratnapura.id])).rows;
  for (const token of [localToken,negativeToken]) assert.equal((await api(`/api/requests/${multiId}/respond`,{status:'accepted'},token)).status,200);
  await collect(multiId,local.user_id,localToken);
  assert.equal((await db.query('SELECT status FROM blood_requests WHERE id=$1',[multiId])).rows[0].status,'Active');
  await collect(multiId,negativeDonor.user_id,negativeToken);
  assert.equal((await db.query('SELECT status FROM blood_requests WHERE id=$1',[multiId])).rows[0].status,'Fulfilled');
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM donations WHERE request_id=$1',[multiId])).rows[0].n,2);
  for (const stock of stockBefore) assert.equal((await db.query('SELECT available_units FROM blood_stocks WHERE organization_id=$1 AND blood_group=$2',[ratnapura.id,stock.blood_group])).rows[0].available_units,stock.available_units);
  const allGroups = await api('/api/requests',{bloodGroups:[...BLOOD_GROUPS],requiredUnits:5,priority:'Emergency',radiusKm:7},bankToken);
  assert.equal(allGroups.status,201);assert.equal(allGroups.data.request.blood_groups.length,8);
  const allReview = await api(`/api/admin/blood-requests/${allGroups.data.request.id}/review`,{decision:'Approved'},adminToken,'PATCH');
  assert.equal(allReview.status,200,JSON.stringify(allReview.data));
  assert.ok((await api('/api/requests/me',undefined,otherGroupToken)).data.alerts.some((r:any)=>r.id===String(allGroups.data.request.id)));
  const allId=String(allGroups.data.request.id),otherDonor=donorFor(ratnapura,'eligible.abpos');
  assert.equal((await api(`/api/requests/${allId}/respond`,{status:'accepted'},otherGroupToken)).status,200);
  const cancelled=await api(`/api/requests/${allId}/attendance`,{donorId:otherDonor.user_id},bankToken);
  assert.equal(cancelled.status,200);
  assert.equal((await api(`/api/requests/mission/${allId}/cancel`,{},otherGroupToken)).status,200);
  assert.equal((await db.query('SELECT status FROM donor_visits WHERE id=$1',[cancelled.data.visit.id])).rows[0].status,'cancelled');
  assert.equal((await api('/api/donors/me/donations',undefined,otherGroupToken)).data.summary.totalDonations,0);
  // Walk-in arrival, no collection, repeat-safe writes and no-show are non-donation records.
  const walkBody={identityConfirmed:true,operationKey:crypto.randomUUID()};
  const walk=await api(`/api/institution/donors/${otherDonor.user_id}/visits`,walkBody,bankToken);
  assert.equal(walk.status,200,JSON.stringify(walk.data));
  assert.equal((await api(`/api/institution/donors/${otherDonor.user_id}/visits`,walkBody,bankToken)).data.visit.id,walk.data.visit.id);
  const walkPath=`/api/institution/donors/${otherDonor.user_id}/visits/${walk.data.visit.id}/outcome`;
  const noCollection={outcome:'not_collected',expectedVersion:walk.data.visit.version,identityConfirmed:true,operationKey:crypto.randomUUID()};
  assert.equal((await api(walkPath,{...noCollection,identityConfirmed:false},bankToken)).status,400);
  assert.equal((await api(walkPath,noCollection,bankToken)).status,200);
  assert.equal((await api('/api/donors/me/donations',undefined,otherGroupToken)).data.summary.totalDonations,0);
  // An accepted donor can be confirmed and marked absent even after request expiry.
  const absent=donorFor(ratnapura,'eligible.aneg'),absentToken=await login(absent.email);
  assert.equal((await api(`/api/requests/${allId}/respond`,{status:'accepted'},absentToken)).status,200);
  const absentVisit=await api(`/api/requests/${allId}/attendance`,{donorId:absent.user_id},bankToken);
  assert.equal(absentVisit.status,200);
  const absentPath=`/api/institution/donors/${absent.user_id}/visits/${absentVisit.data.visit.id}/outcome`;
  await db.query("UPDATE blood_requests SET expires_at=NOW()-INTERVAL '1 minute' WHERE id=$1",[allId]);
  assert.equal((await api(absentPath,{outcome:'no_show',expectedVersion:1,identityConfirmed:true,operationKey:crypto.randomUUID()},bankToken)).status,200);
  await db.query("UPDATE blood_requests SET expires_at=NOW()+INTERVAL '1 day' WHERE id=$1",[allId]);
  assert.equal((await api('/api/donors/me/donations',undefined,absentToken)).data.summary.totalDonations,0);
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM donor_visit_events WHERE visit_id=$1',[absentVisit.data.visit.id])).rows[0].n,2);
  console.log('PASS: attendance notifications, exact masked ID/NIC lookup, cancellation, walk-in, no collection, no-show after expiry, separate inventory, duplicate saves and stale forms');
  // Institution scope and immutable collection records, including rollback on audit failure.
  await db.query("INSERT INTO users(email,password_hash,role,organization_id,is_bank_account) VALUES('visits.other@example.com',$1,'bloodbank_staff',$2,true)",[passwordHash,banks[1].id]);
  const otherBankToken=await login('visits.other@example.com');
  assert.equal((await api(`/api/requests/${allId}/attendance`,{donorId:otherDonor.user_id},otherBankToken)).status,403);
  assert.equal((await api(walkPath,{...noCollection,operationKey:crypto.randomUUID()},otherBankToken)).status,404);
  assert.equal((await api(`/api/institution/donors/${otherDonor.user_id}`,undefined,otherGroupToken)).status,403);
  const secondWalk=await api(`/api/institution/donors/${otherDonor.user_id}/visits`,{identityConfirmed:true,operationKey:crypto.randomUUID()},bankToken);
  assert.equal(secondWalk.status,200);
  const collectionPath=`/api/institution/donors/${otherDonor.user_id}/visits/${secondWalk.data.visit.id}/outcome`;
  const walkCollection={outcome:'collected',expectedVersion:1,identityConfirmed:true,operationKey:crypto.randomUUID(),collectionDate:(await api(`/api/institution/donors/${otherDonor.user_id}`,undefined,bankToken)).data.today};
  await db.query("ALTER TABLE audit_logs ADD CONSTRAINT test_visit_audit CHECK (action <> 'DONATION_CONFIRMED') NOT VALID");
  assert.equal((await api(collectionPath,walkCollection,bankToken)).status,400);
  assert.equal((await db.query('SELECT count(*)::integer AS n FROM donations WHERE visit_id=$1',[secondWalk.data.visit.id])).rows[0].n,0);
  assert.equal((await db.query('SELECT status FROM donor_visits WHERE id=$1',[secondWalk.data.visit.id])).rows[0].status,'arrived');
  assert.equal((await api('/api/donors/me',undefined,otherGroupToken)).data.totalDonations,0);
  await db.query('ALTER TABLE audit_logs DROP CONSTRAINT test_visit_audit');
  const simultaneous=await Promise.all([api(collectionPath,walkCollection,bankToken),api(collectionPath,{...walkCollection,operationKey:crypto.randomUUID()},bankToken)]);
  assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,409]);
  assert.equal((await api('/api/donors/me/donations',undefined,otherGroupToken)).data.summary.totalDonations,1);
  assert.equal((await db.query('SELECT request_id,blood_group FROM donations WHERE visit_id=$1',[secondWalk.data.visit.id])).rows[0].request_id,null);
  console.log('PASS: foreign institutions and donors cannot mutate visits; failed audit rolls back collection; concurrent collection creates one walk-in donation');
  const lateDonor=donorFor(ratnapura,'eligible.abneg'),lateToken=await login(lateDonor.email);
  assert.equal((await api(`/api/requests/${allId}/respond`,{status:'accepted'},lateToken)).status,200);
  const lateVisit=(await api(`/api/requests/${allId}/attendance`,{donorId:lateDonor.user_id},bankToken)).data.visit;
  const latePath=`/api/institution/donors/${lateDonor.user_id}/visits/${lateVisit.id}/outcome`;
  assert.equal((await api(latePath,{outcome:'arrived',expectedVersion:1,identityConfirmed:true,operationKey:crypto.randomUUID()},bankToken)).status,200);
  assert.equal((await api(`/api/requests/${allId}/status`,{status:'Cancelled'},bankToken,'PATCH')).status,200);
  const lateDate=(await api(`/api/institution/donors/${lateDonor.user_id}`,undefined,bankToken)).data.today;
  assert.equal((await api(latePath,{outcome:'collected',expectedVersion:2,identityConfirmed:true,operationKey:crypto.randomUUID(),collectionDate:lateDate},bankToken)).status,200);
  assert.equal((await db.query('SELECT status FROM blood_requests WHERE id=$1',[allId])).rows[0].status,'Cancelled','Recording an actual collection never reopens a closed request');
  assert.equal((await api('/api/donors/me',undefined,lateToken)).data.totalDonations,1);
  console.log('PASS: actual collection remains recordable after linked request closure without reopening it');
  const {donationIntervalEnforced}=await import('./config/donationInterval');
  const localBefore=(await api('/api/donors/me',undefined,localToken)).data;
  for(let round=0;round<2;round++) {
    const probe=await api('/api/requests',{bloodGroups:['O+'],requiredUnits:1,priority:'Emergency',radiusKm:7},bankToken);
    assert.equal(probe.status,201);
    const probeId=String(probe.data.request.id);
    assert.equal((await api(`/api/admin/blood-requests/${probeId}/review`,{decision:'Approved'},adminToken,'PATCH')).status,200);
    if(round===0) {
      process.env.NODE_ENV='production';process.env.ENFORCE_DONATION_INTERVAL='false';
      assert.equal(donationIntervalEnforced(),true,'Production ignores a testing override');
      const productionFeed=(await api('/api/requests/me',undefined,localToken)).data;
      const visible=productionFeed.alerts.find((r:any)=>r.id===probeId);
      assert.ok(visible,'A recorded donation does not hide matching requests in production');
      assert.equal(visible.canAccept,false);assert.ok(visible.acceptanceBlockedReason.includes('recorded donation interval'));
      assert.equal(visible.nextEligibleDate,localBefore.nextEligibleDate);
      const home=(await api('/api/donors/home',undefined,localToken)).data;
      assert.equal(home.emergencyMatch.canAccept,false);
      assert.ok(home.requests.some((r:any)=>r.id===probeId && r.canAccept===false));
      assert.equal((await api(`/api/requests/${probeId}/respond`,{status:'accepted'},localToken)).status,409,'Direct API acceptance is blocked in production');
    }
    process.env.NODE_ENV='development';process.env.ENFORCE_DONATION_INTERVAL='false';
    assert.equal(donationIntervalEnforced(),false);
    const developmentFeed=(await api('/api/requests/me',undefined,localToken)).data;
    assert.equal(developmentFeed.alerts.find((r:any)=>r.id===probeId).canAccept,true,'Development UI allows repeated testing');
    assert.equal((await api(`/api/requests/${probeId}/respond`,{status:'accepted'},localToken)).status,200);
    const visit=(await api(`/api/requests/${probeId}/attendance`,{donorId:local.user_id},bankToken)).data.visit;
    const path=`/api/institution/donors/${local.user_id}/visits/${visit.id}/outcome`;
    assert.equal((await api(path,{outcome:'arrived',expectedVersion:1,identityConfirmed:true,operationKey:crypto.randomUUID()},bankToken)).status,200);
    const body={outcome:'collected',expectedVersion:2,identityConfirmed:true,operationKey:crypto.randomUUID(),collectionDate:(await api(`/api/institution/donors/${local.user_id}`,undefined,bankToken)).data.today};
    if(round===0) {
      process.env.NODE_ENV='production';
      assert.equal((await api(path,body,bankToken)).status,409,'Production also protects the collection endpoint');
      process.env.NODE_ENV='development';
    }
    const done=await api(path,body,bankToken);assert.equal(done.status,200,JSON.stringify(done.data));
    const saved=(await api('/api/donors/me',undefined,localToken)).data;
    assert.equal(saved.totalDonations,localBefore.totalDonations+round+1);
    assert.equal(saved.lastDonationDate,body.collectionDate);
    assert.equal(saved.nextEligibleDate,localBefore.nextEligibleDate,'Testing bypass keeps the configured eligibility calculation accurate');
  }
  process.env.ENFORCE_DONATION_INTERVAL='true';
  console.log('PASS: production browsing after donation, disabled acceptance and direct API protection; development repeats acceptance and collection with accurate profile dates');
  // Clearing the inbox is separate from request response and clinical history.
  const clearRequest=await api('/api/requests',{bloodGroups:['A-'],requiredUnits:1,priority:'Emergency',radiusKm:7},bankToken);
  assert.equal(clearRequest.status,201);
  const clearRequestId=String(clearRequest.data.request.id);
  assert.equal((await api(`/api/admin/blood-requests/${clearRequestId}/review`,{decision:'Approved'},adminToken,'PATCH')).status,200);
  assert.equal((await api(`/api/requests/${clearRequestId}/respond`,{status:'accepted'},absentToken)).status,200);
  const clearNotice=(await db.query('SELECT id FROM notifications WHERE request_id=$1 AND donor_id=$2',[clearRequestId,absent.user_id])).rows[0];
  const otherNotice=(await db.query('SELECT id,dismissed_at FROM notifications WHERE donor_id=$1 ORDER BY id DESC LIMIT 1',[recipient.user_id])).rows[0];
  assert.equal((await api(`/api/notifications/${otherNotice.id}/clear`,{},absentToken,'PATCH')).status,404);
  assert.equal((await api(`/api/notifications/${clearNotice.id}/clear`,{},bankToken,'PATCH')).status,403);
  assert.equal((await api(`/api/notifications/${clearNotice.id}/clear`,{},undefined,'PATCH')).status,401);
  const clearDevice=crypto.randomUUID();
  await db.query(`INSERT INTO push_devices(id,user_id,token,family_id) SELECT $1,$2,$3,family_id FROM refresh_tokens WHERE user_id=$2 AND NOT is_revoked ORDER BY created_at DESC LIMIT 1`,[clearDevice,absent.user_id,'synthetic-clear-device-'+clearDevice]);
  await db.query('INSERT INTO push_delivery_jobs(notification_id,device_id) VALUES($1,$2)',[clearNotice.id,clearDevice]);
  assert.equal((await api(`/api/notifications/${clearNotice.id}/clear`,{},absentToken,'PATCH')).status,200);
  assert.equal((await api(`/api/notifications/${clearNotice.id}/clear`,{},absentToken,'PATCH')).status,200,'Repeated clearing is safe');
  assert.ok(!(await api('/api/notifications',undefined,absentToken)).data.some((n:any)=>n.id===String(clearNotice.id)));
  assert.equal((await api('/api/requests/me',undefined,absentToken)).data.activeMission.id,clearRequestId,'Clearing an active request notice does not cancel the mission');
  const clearRow=(await db.query('SELECT response_status,closed_at,read_at,dismissed_at FROM notifications WHERE id=$1',[clearNotice.id])).rows[0];
  assert.equal(clearRow.response_status,'accepted');assert.equal(clearRow.closed_at,null);assert.ok(clearRow.read_at&&clearRow.dismissed_at);
  assert.equal((await db.query('SELECT status FROM push_delivery_jobs WHERE notification_id=$1',[clearNotice.id])).rows[0].status,'cancelled');
  const bankResponse=(await api(`/api/requests/${clearRequestId}`,undefined,bankToken)).data.responses.find((r:any)=>r.donor_id===absent.user_id);
  assert.equal(bankResponse.response_status,'accepted');
  const clearSnapshot=(await db.query("INSERT INTO notifications(donor_id,title,message,kind,category) VALUES($1,'Older notice','Synthetic','community_impact','system') RETURNING id",[absent.user_id])).rows[0].id;
  const newer=(await db.query("INSERT INTO notifications(donor_id,title,message,kind,category) VALUES($1,'New arrival','Synthetic','community_impact','system') RETURNING id",[absent.user_id])).rows[0].id;
  assert.equal((await api('/api/notifications/clear-all',{},absentToken,'PATCH')).status,400);
  assert.equal((await api('/api/notifications/clear-all',{throughId:clearSnapshot},absentToken,'PATCH')).status,200);
  assert.equal((await api('/api/notifications/clear-all',{throughId:clearSnapshot},absentToken,'PATCH')).status,200);
  assert.deepEqual((await api('/api/notifications',undefined,absentToken)).data.map((n:any)=>n.id),[String(newer)],'New notifications survive the clear-all cutoff');
  assert.equal((await api('/api/requests/me',undefined,absentToken)).data.unreadNotificationsCount,1);
  assert.equal((await api('/api/donors/home',undefined,absentToken)).data.donor.unreadNotificationsCount,1);
  assert.equal((await db.query('SELECT dismissed_at FROM notifications WHERE id=$1',[otherNotice.id])).rows[0].dismissed_at,otherNotice.dismissed_at,'Other donors are unaffected');
  const health=await api('/api/institution/health-alerts',{donorId:absent.user_id,subject:'Synthetic follow-up',message:'Private test message'},bankToken);
  assert.equal(health.status,201);
  const healthNotice=(await db.query('SELECT notification_id FROM health_alerts WHERE id=$1',[health.data.alert.id])).rows[0].notification_id;
  assert.equal((await api(`/api/notifications/${healthNotice}/clear`,{},absentToken,'PATCH')).status,200);
  assert.equal((await api(`/api/notifications/${healthNotice}/health-message`,undefined,absentToken)).status,200,'Clearing preserves the private health-message source');
  assert.equal((await api(`/api/notifications/${healthNotice}/health-message`,undefined,localToken)).status,404);
  await db.query("ALTER TABLE audit_logs ADD CONSTRAINT test_clear_audit CHECK (action <> 'DONOR_NOTIFICATIONS_CLEARED') NOT VALID");
  assert.equal((await api(`/api/notifications/${newer}/clear`,{},absentToken,'PATCH')).status,400);
  assert.equal((await db.query('SELECT dismissed_at FROM notifications WHERE id=$1',[newer])).rows[0].dismissed_at,null,'Audit failure rolls back clearing');
  await db.query('ALTER TABLE audit_logs DROP CONSTRAINT test_clear_audit');
  const restoredDonor=donorFor(ratnapura,'eligible.apos');
  const restoredRequest=requests.get(`${ratnapura.id}:A+`)!;
  const restoredToken=await login(restoredDonor.email);
  const restoredNotice=(await db.query('SELECT id FROM notifications WHERE donor_id=$1 AND request_id=$2',[restoredDonor.user_id,restoredRequest])).rows[0].id;
  assert.equal((await api(`/api/notifications/${restoredNotice}/clear`,{},restoredToken,'PATCH')).status,200);
  await db.query('UPDATE notifications SET closed_at=NOW() WHERE id=$1',[restoredNotice]);
  await transaction(client=>dispatchMatches(client,restoredRequest));
  assert.ok((await db.query('SELECT dismissed_at FROM notifications WHERE id=$1',[restoredNotice])).rows[0].dismissed_at,'Dispatch cannot resurrect a cleared notice');
  assert.ok(!(await api('/api/notifications',undefined,restoredToken)).data.some((n:any)=>n.id===String(restoredNotice)));
  console.log('PASS: owner-only persistent notification clearing, new-arrival cutoff, unread counts, queued push cancellation, audit rollback, private message retention and active mission preservation');
  const realNow = Date.now;
  try {
    Date.now = () => realNow() - 60000;
    await transaction(client=>lockRequest(client,allGroups.data.request.id));
  } finally { Date.now = realNow; }
  await db.query("UPDATE blood_requests SET created_at=NOW()+INTERVAL '1 hour' WHERE id=$1",[allGroups.data.request.id]);
  await assert.rejects(()=>transaction(client=>lockRequest(client,allGroups.data.request.id)),/not opened yet/);
  console.log('PASS: one multi-group approval reaches O+ and O- exactly once, excludes other groups/distant donors, shares one unit target, records each donor blood group and keeps inventory separate; all-group selection supported');
  // Exercise home-location updates through the authorized HTTP API, then prove
  // matching uses those saved coordinates without changing unrelated donor data.
  await db.query("UPDATE notifications SET closed_at=NOW() WHERE donor_id=$1 AND response_status='accepted'",[local.user_id]);
  await db.query("UPDATE donor_profiles SET is_available=true,consent_status='granted',consent_recorded_at=NOW(),availability_updated_at=NOW(),last_donation_date=NULL,next_eligible_date=NULL WHERE user_id=$1",[local.user_id]);
  await db.query('DELETE FROM donations WHERE donor_id=$1',[local.user_id]);
  const originalHome = (await api('/api/donors/me',undefined,localToken)).data;
  const homeBody = { address:'TEST ONLY - Home Lane, Ratnapura',latitude:Number(ratnapura.latitude),longitude:Number(ratnapura.longitude),homeLocationConfirmed:true };
  assert.equal((await api('/api/donors/me',homeBody,undefined,'PATCH')).status,401);
  assert.equal((await api('/api/donors/me',{...homeBody,latitude:undefined},localToken,'PATCH')).status,400);
  assert.equal((await api('/api/donors/me',{...homeBody,latitude:0},localToken,'PATCH')).status,400);
  assert.equal((await api('/api/donors/me',{...homeBody,homeLocationConfirmed:false},localToken,'PATCH')).status,400);
  const savedHome = await api('/api/donors/me',homeBody,localToken,'PATCH');
  assert.equal(savedHome.status,200,JSON.stringify(savedHome.data));
  assert.ok(savedHome.data.homeLocationConfirmedAt);
  assert.equal(savedHome.data.address,homeBody.address);
  for (const key of ['district','fullName','phone','nicNumber','bloodGroup']) assert.equal(savedHome.data[key],originalHome[key]);
  assert.equal((await api('/api/donors/me',undefined,localToken)).data.latitude,homeBody.latitude);
  const radiusRequest=(await db.query(`INSERT INTO blood_requests(organization_id,blood_group,blood_groups,required_units,priority,status,approval_status,radius_km,expires_at)
    VALUES($1,$2::text,ARRAY[$2::text],1,'Normal','Active','Approved',7,NOW()+INTERVAL '1 day') RETURNING id`,[ratnapura.id,local.blood_group])).rows[0].id;
  assert.ok((await matchedRequests(String(local.user_id))).some(r=>r.id===radiusRequest),'Saved home inside 7 km is matched');
  assert.equal((await api('/api/donors/me',{...homeBody,latitude:homeBody.latitude+0.15},localToken,'PATCH')).status,200);
  assert.ok(!(await matchedRequests(String(local.user_id))).some(r=>r.id===radiusRequest),'Moving saved home outside 7 km excludes the request');
  assert.equal((await api('/api/donors/me',{fullName:originalHome.fullName},localToken,'PATCH')).data.homeLocationConfirmedAt != null,true,'Unrelated edits retain confirmation');
  console.log('PASS: authenticated home address/pin persistence, validation, protected fields and inside/outside 7 km matching');
  console.log('All donor matching integration checks passed.');
}

main().catch(error=>{console.error('Matching test failed:',error);process.exitCode=1;}).finally(async()=>{
  if (server) await new Promise<void>(resolve=>server!.close(()=>resolve()));
  await db?.end();
  if (created) await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`);
  await admin.end();
});
