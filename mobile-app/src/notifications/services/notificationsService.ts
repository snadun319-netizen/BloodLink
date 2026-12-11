import { api } from '../../services/api';
import { AppNotification } from '../types/notifications';

export const USE_MOCK = false;

export async function fetchNotifications(): Promise<AppNotification[]> {
    const { data } = await api.authGet<AppNotification[]>('/notifications');
    return [...data].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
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

export interface PrivateHealthMessage { subject: string; message: string; institution: string; created_at: string }
export async function fetchPrivateHealthMessage(id: string): Promise<PrivateHealthMessage> {
    const { data } = await api.authGet<{ alert: PrivateHealthMessage }>(`/notifications/${encodeURIComponent(id)}/health-message`);
    return data.alert;
}
