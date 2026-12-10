import { api, getApiUrl } from '../../services/api';
import { DonationHistoryData } from '../types/history';

export const USE_MOCK = false;

export async function fetchDonationHistory(): Promise<DonationHistoryData> {
    const { data } = await api.authGet<DonationHistoryData>('/donors/me/donations');
    return { ...data, records: [...data.records].sort((a, b) => new Date(b.donatedAt).getTime() - new Date(a.donatedAt).getTime()) };
}

export async function fetchDonorRecordUrl(): Promise<string | null> {
    const { data } = await api.authGet<{ url: string }>('/donors/me/donation-record');
    return data.url ? getApiUrl(data.url) : null;
}
