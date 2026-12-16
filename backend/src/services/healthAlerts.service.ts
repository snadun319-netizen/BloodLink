import { PoolClient } from 'pg';
import { donationInterval } from './coordination.service';
import { donationIntervalEnforced } from '../config/donationInterval';
import { SQL_COLOMBO_TODAY, colomboToday } from '../utils/colomboDate';

export const ALERT_SEVERITIES = ['Critical', 'High', 'Moderate', 'Informational'] as const;
export type AlertSeverity = (typeof ALERT_SEVERITIES)[number];

export const SCREENING_STATUSES = [
  'Initial screening result',
  'Reactive / concerning screening result',
  'Confirmatory testing required',
  'Clinically confirmed finding',
  'Temporary donation deferral',
  'Permanent donation deferral',
  'Resolved follow-up',
] as const;
export type ScreeningStatus = (typeof SCREENING_STATUSES)[number];

export const ALERT_STATUSES = [
  'Draft',
  'Pending approval',
  'Published',
  'Follow-up in progress',
  'Resolved',
  'Corrected',
  'Withdrawn',
] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];

export const DONOR_VISIBLE_ALERT_STATUSES: AlertStatus[] = [
  'Published',
  'Follow-up in progress',
  'Resolved',
  'Corrected',
  'Withdrawn',
];

export const CLINICAL_DISCLAIMER =
  'Eligibility and screening notices are informational only. An initial or reactive screening result is not a confirmed diagnosis and requires further evaluation by qualified blood-bank personnel.';

export interface ActiveRestriction {
  id: number;
  restriction_type: 'temporary_deferral' | 'permanent_deferral';
  reason: string;
  effective_date: string;
  review_date: string | null;
  organization_id: number;
  organization_name: string;
  authorized_at: string;
}

export interface GlobalDonorSummary {
  total_donations: number;
  last_donation_date: string | null;
  days_since_last_donation: number | null;
  next_eligible_date: string | null;
  interval_eligible: boolean;
  previous_institutions: string[];
  donation_history: Array<{
    id: number;
    donation_date: string;
    units_donated: number;
    blood_group: string;
    institution: string;
    organization_id: number;
    status: string;
  }>;
}

export interface DonorSafetySummary {
  total_alerts: number;
  active_alerts: number;
  resolved_alerts: number;
  follow_up_required_alerts: number;
  most_recent_alert_date: string | null;
  most_recent_institution: string | null;
  most_recent_donation_id: number | null;
  active_restrictions: ActiveRestriction[];
  temporary_deferrals: number;
  permanent_deferrals: number;
}

export function daysSinceColomboDate(dateValue: string | Date | null): number | null {
  if (!dateValue) return null;
  const iso =
    dateValue instanceof Date
      ? new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Colombo',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(dateValue)
      : String(dateValue).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const today = colomboToday();
  const [ty, tm, td] = today.split('-').map(Number);
  const [dy, dm, dd] = iso.split('-').map(Number);
  const diff = Math.floor((Date.UTC(ty, tm - 1, td) - Date.UTC(dy, dm - 1, dd)) / 86400000);
  return diff >= 0 ? diff : 0;
}

export async function recordAlertEvent(
  client: PoolClient,
  healthAlertId: number,
  actorId: string | number | null,
  organizationId: string | number | null,
  eventType: string,
  note = '',
): Promise<void> {
  await client.query(
    `INSERT INTO health_alert_events(health_alert_id, actor_id, organization_id, event_type, note)
     VALUES ($1, $2, $3, $4, $5)`,
    [healthAlertId, actorId, organizationId, eventType, note.slice(0, 1000)],
  );
}

export async function getActiveClinicalRestrictions(
  client: PoolClient,
  donorId: string | number,
): Promise<ActiveRestriction[]> {
  const { rows } = await client.query<ActiveRestriction>(
    `SELECT r.id, r.restriction_type, r.reason, r.effective_date::text, r.review_date::text,
            r.organization_id, o.name AS organization_name, r.authorized_at::text
     FROM donor_health_restrictions r
     JOIN organizations o ON o.id = r.organization_id
     WHERE r.donor_id = $1
       AND r.status = 'active'
       AND r.effective_date <= ${SQL_COLOMBO_TODAY}
       AND (r.restriction_type = 'permanent_deferral' OR r.review_date IS NULL OR r.review_date >= ${SQL_COLOMBO_TODAY})
     ORDER BY r.id DESC`,
    [donorId],
  );
  return rows;
}

export async function getGlobalDonorSummary(
  client: PoolClient,
  donorId: string | number,
): Promise<GlobalDonorSummary> {
  const interval = donationInterval();
  const summaryRow = (
    await client.query(
      `SELECT
         (SELECT COUNT(*)::integer FROM donations WHERE donor_id = $1) AS total_donations,
         GREATEST(dp.last_donation_date, (SELECT MAX(donation_date) FROM donations WHERE donor_id = $1))::text AS last_donation_date,
         GREATEST(
           dp.next_eligible_date,
           dp.last_donation_date + $2::interval,
           (SELECT MAX(donation_date) + $2::interval FROM donations WHERE donor_id = $1)
         )::date::text AS next_eligible_date
       FROM donor_profiles dp
       WHERE dp.user_id = $1`,
      [donorId, interval],
    )
  ).rows[0] as
    | { total_donations: number; last_donation_date: string | null; next_eligible_date: string | null }
    | undefined;

  const { rows: history } = await client.query<{
    id: number;
    donation_date: string;
    units_donated: number;
    blood_group: string;
    institution: string;
    organization_id: number;
  }>(
    `SELECT d.id, d.donation_date::text, d.units_donated, d.blood_group, o.name AS institution, d.organization_id
     FROM donations d
     JOIN organizations o ON o.id = d.organization_id
     WHERE d.donor_id = $1
     ORDER BY d.donation_date DESC, d.id DESC
     LIMIT 50`,
    [donorId],
  );

  const lastDate = summaryRow?.last_donation_date || null;
  const nextEligible = summaryRow?.next_eligible_date || null;
  const today = colomboToday();
  const intervalEligible = !donationIntervalEnforced() || !nextEligible || nextEligible <= today;
  const previousInstitutions = Array.from(new Set(history.map((h) => h.institution)));

  return {
    total_donations: summaryRow?.total_donations ?? 0,
    last_donation_date: lastDate,
    days_since_last_donation: daysSinceColomboDate(lastDate),
    next_eligible_date: nextEligible,
    interval_eligible: intervalEligible,
    previous_institutions: previousInstitutions,
    donation_history: history.map((h) => ({ ...h, status: 'Completed' })),
  };
}

export async function getDonorSafetySummary(
  client: PoolClient,
  donorId: string | number,
): Promise<DonorSafetySummary> {
  const countsRow = (
    await client.query(
      `SELECT
         COUNT(*)::integer AS total_alerts,
         COUNT(*) FILTER (WHERE alert_status IN ('Published', 'Follow-up in progress'))::integer AS active_alerts,
         COUNT(*) FILTER (WHERE alert_status = 'Resolved')::integer AS resolved_alerts,
         COUNT(*) FILTER (WHERE alert_status IN ('Published', 'Follow-up in progress') AND review_date IS NOT NULL)::integer AS follow_up_required_alerts
       FROM health_alerts
       WHERE donor_id = $1
         AND alert_status NOT IN ('Draft', 'Pending approval', 'Withdrawn')`,
      [donorId],
    )
  ).rows[0] as {
    total_alerts: number;
    active_alerts: number;
    resolved_alerts: number;
    follow_up_required_alerts: number;
  };

  const recentRow = (
    await client.query(
      `SELECT a.created_at::text AS most_recent_alert_date, o.name AS most_recent_institution, a.donation_id AS most_recent_donation_id
       FROM health_alerts a
       JOIN organizations o ON o.id = a.organization_id
       WHERE a.donor_id = $1
         AND a.alert_status NOT IN ('Draft', 'Pending approval', 'Withdrawn')
       ORDER BY a.id DESC
       LIMIT 1`,
      [donorId],
    )
  ).rows[0] as
    | {
        most_recent_alert_date: string;
        most_recent_institution: string;
        most_recent_donation_id: number | null;
      }
    | undefined;

  const activeRestrictions = await getActiveClinicalRestrictions(client, donorId);

  return {
    total_alerts: countsRow.total_alerts,
    active_alerts: countsRow.active_alerts,
    resolved_alerts: countsRow.resolved_alerts,
    follow_up_required_alerts: countsRow.follow_up_required_alerts,
    most_recent_alert_date: recentRow?.most_recent_alert_date || null,
    most_recent_institution: recentRow?.most_recent_institution || null,
    most_recent_donation_id: recentRow?.most_recent_donation_id ?? null,
    active_restrictions: activeRestrictions,
    temporary_deferrals: activeRestrictions.filter((r) => r.restriction_type === 'temporary_deferral').length,
    permanent_deferrals: activeRestrictions.filter((r) => r.restriction_type === 'permanent_deferral').length,
  };
}
