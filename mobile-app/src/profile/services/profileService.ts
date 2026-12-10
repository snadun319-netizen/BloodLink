// src/services/profileService.ts
// API layer for donor profile management.

import { api } from '../../services/api';
import { BloodGroup, DonorProfile, EditableProfileFields, PickedFile } from '../types/profile';

// Keep a flag so the screen can still be demoed without a backend if needed.
// Default is false so logged-in donors load their real profile from the backend.
export const USE_MOCK = false;

// Backwards-compatibility stub (tokens are managed automatically by AuthContext and api.ts)
export function setAuthToken(_token: string | null) {}

// ---------------------------------------------------------------- mock data
let mockProfile: DonorProfile = {
    id: 'donor-001',
    fullName: 'Kavindu Perera',
    phone: '+94 77 123 4567',
    district: 'Ratnapura',
    donorSince: '2022-12-01',
    bloodGroup: 'O-',
    isAvailable: true,
    totalDonations: 7,
    lastDonationDate: '2024-02-15',
    lastDonationPlace: 'Ratnapura Base',
    bloodGroupVerification: 'approved',
    verifiedBy: 'National Blood Bank',
    verifiedAt: '2022-12-10',
    nicNumber: '199812345678V',
    nicVerified: false,
    document: {
        id: 'doc-001',
        fileName: 'blood_report_dec22.pdf',
        sizeBytes: 1.2 * 1024 * 1024,
        status: 'rejected',
        rejectionReason:
            'Uploaded document was illegible or expired. Please upload a clear photo or PDF issued within the last 6 months.',
        uploadedAt: '2022-12-05',
    },
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const VALID_BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// --------------------------------------------------------------- public API
export async function fetchMyProfile(): Promise<DonorProfile> {
    if (USE_MOCK) {
        await wait(500);
        return { ...mockProfile };
    }

    const response = await api.authGet<DonorProfile>('/donors/me');
    return readProfile(response.data);
}

export async function updateMyProfile(fields: Partial<EditableProfileFields>): Promise<DonorProfile> {
    if (USE_MOCK) {
        await wait(500);
        mockProfile = { ...mockProfile, ...fields };
        return { ...mockProfile };
    }
    const response = await api.authPatch<DonorProfile>('/donors/me', fields);
    return readProfile(response.data);
}

export async function setMyAvailability(isAvailable: boolean): Promise<DonorProfile> {
    if (USE_MOCK) {
        await wait(300);
        mockProfile = { ...mockProfile, isAvailable };
        return { ...mockProfile };
    }
    const response = await api.authPatch<DonorProfile>('/donors/me/availability', { isAvailable });
    return readProfile(response.data);
}

export async function uploadVerificationDocument(file: PickedFile): Promise<DonorProfile> {
    if (USE_MOCK) {
        await wait(900);
        mockProfile = {
            ...mockProfile,
            bloodGroupVerification:
                mockProfile.bloodGroupVerification === 'approved' ? 'approved' : 'pending',
            document: {
                id: `doc-${Date.now()}`,
                fileName: file.name,
                sizeBytes: file.size,
                status: 'pending',
                uploadedAt: new Date().toISOString(),
            },
        };
        return { ...mockProfile };
    }
    throw new Error('This feature is not connected to the backend yet.');
}

function readProfile(profile: DonorProfile | undefined): DonorProfile {
    if (!profile || typeof profile.fullName !== 'string' || !VALID_BLOOD_GROUPS.includes(profile.bloodGroup)) {
        throw new Error('We could not load your saved profile. Please refresh and try again.');
    }
    return profile;
}
