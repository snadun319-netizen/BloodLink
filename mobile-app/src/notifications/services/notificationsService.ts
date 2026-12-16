import { api } from '../../services/api';
import { AppNotification } from '../types/notifications';

export const USE_MOCK = false;

export async function fetchNotifications(before?: number, limit?: number): Promise<AppNotification[]> {
  const { data } = await api.authGet<AppNotification[]>('/notifications' + (limit ? '?limit=' + limit + (before ? '&before=' + before : '') : ''));
  return [...data].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export async function markNotificationRead(id: string): Promise<void> {
  await api.authPatch(`/notifications/${encodeURIComponent(id)}/read`, {});
}

export async function markAllNotificationsRead(): Promise<void> {
  await api.authPatch('/notifications/read-all', {});
}

export async function clearNotification(id: string): Promise<void> {
  await api.authPatch(`/notifications/${encodeURIComponent(id)}/clear`, {});
}

export async function clearAllNotifications(throughId: number): Promise<void> {
  await api.authPatch('/notifications/clear-all', { throughId });
}

export interface PrivateHealthMessage {
  id?: number;
  subject: string;
  message: string;
  institution: string;
  created_at: string;
  severity?: 'Critical' | 'High' | 'Moderate' | 'Informational';
  finding_category?: string;
  screening_status?: string;
  recommended_actions?: string;
  follow_up_instructions?: string;
  contact_details?: string;
  effective_date?: string | null;
  review_date?: string | null;
  alert_status?: string;
  acknowledgement_status?: 'Unacknowledged' | 'Acknowledged';
  acknowledged_at?: string | null;
  resolution_notes?: string;
  resolved_at?: string | null;
  donation_id?: number | null;
  donation_date?: string | null;
  disclaimer?: string;
}

export interface ActiveClinicalRestriction {
  id: number;
  restriction_type: 'temporary_deferral' | 'permanent_deferral';
  reason: string;
  effective_date: string;
  review_date: string | null;
  organization_name: string;
}

export interface DonorHealthAlertsResponse {
  alerts: PrivateHealthMessage[];
  activeRestrictions: ActiveClinicalRestriction[];
  disclaimer: string;
}

export async function fetchPrivateHealthMessage(id: string): Promise<PrivateHealthMessage> {
  const { data } = await api.authGet<{ alert: PrivateHealthMessage; disclaimer?: string }>(
    `/notifications/${encodeURIComponent(id)}/health-message`,
  );
  return { ...data.alert, disclaimer: data.disclaimer };
}

export async function fetchDonorHealthAlerts(): Promise<DonorHealthAlertsResponse> {
  const { data } = await api.authGet<DonorHealthAlertsResponse>('/donors/me/health-alerts');
  return data;
}

export async function fetchDonorHealthAlertDetail(id: number): Promise<PrivateHealthMessage> {
  const { data } = await api.authGet<{ alert: PrivateHealthMessage; disclaimer?: string }>(
    `/donors/me/health-alerts/${id}`,
  );
  return { ...data.alert, disclaimer: data.disclaimer };
}

export interface BloodCampDetails {
  id: string;
  title: string;
  organizationName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  district: string;
  latitude: number;
  longitude: number;
  description: string;
  status: 'Draft' | 'Published' | 'Cancelled' | 'Completed';
  cancellationReason: string | null;
  flyer: { id: string; fileName: string; mimeType: string } | null;
}

export async function fetchCampDetails(notificationId: string): Promise<BloodCampDetails> {
  const { data } = await api.authGet<{ camp: BloodCampDetails }>(
    `/notifications/${encodeURIComponent(notificationId)}/camp`,
  );
  return data.camp;
}

export async function fetchCampFlyerBlob(
  notificationId: string,
): Promise<{ blob: Blob; mimeType: string }> {
  return api.authGetBlob(`/notifications/${encodeURIComponent(notificationId)}/camp/flyer`);
}

export async function acknowledgeHealthAlert(
  id: number,
): Promise<{ id: number; acknowledgement_status: 'Acknowledged'; acknowledged_at: string }> {
  const { data } = await api.authPost<{
    alert: { id: number; acknowledgement_status: 'Acknowledged'; acknowledged_at: string };
  }>(`/donors/me/health-alerts/${id}/acknowledge`, {});
  return data.alert;
}
