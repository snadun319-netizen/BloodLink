export interface Organization {
  id: number; name: string; type: 'bloodbank' | 'hospital'; district: string | null;
  address: string | null; contact_phone: string | null; contact_email: string | null;
  latitude: string | null; longitude: string | null; registration_evidence_url: string | null;
  department: string | null; account_email: string | null;
  verification_status: 'pending' | 'approved' | 'rejected'; is_active: boolean;
  created_at: string; staff_count: number; total_units: number; critical_groups: number; active_requests: number;
}
export interface Staff {
  id: number; email: string; role: 'bloodbank_staff' | 'hospital_staff'; organization_id: number;
  organization_name: string; organization_status: string; organization_active: boolean;
  status: 'active' | 'suspended'; created_at: string;
  is_bank_account?: boolean; must_change_password?: boolean;
}
export interface BankAccount extends Omit<Staff, 'organization_id' | 'organization_name' | 'organization_status' | 'organization_active'> {
  organization_id: number | null;
  organization_name: string | null; organization_status: string | null; organization_active: boolean | null;
}
export interface AccountCredentials { email: string; password: string }
export interface Overview {
  total_banks: number; active_banks: number; pending_banks: number; critical_groups: number; active_requests: number;
  stock: { blood_group: string; units: number }[];
}
export interface Details {
  organization: Organization;
  stock: { blood_group: string; available_units: number; status: string; updated_at: string }[];
  staff: Staff[];
  requests: { id: number; blood_group: string; blood_groups?: string[] | null; required_units: number; priority: string; created_at: string }[];
}
export interface BloodRequest {
  blood_groups?: string[] | null;
  id: number; organization_id: number; blood_group: string; required_units: number; priority: 'Normal' | 'Urgent' | 'Emergency';
  radius_km: number; status: 'Active' | 'Fulfilled' | 'Cancelled'; approval_status: 'Pending' | 'Approved' | 'Rejected';
  reason: string; department: string; created_at: string; reviewed_at: string | null; review_reason: string | null;
  accepted_donors: number; donated_units: number;
  expires_at?:string|null;outreach_target?:number|null;is_simulated?:boolean;source_status?:string|null;
  organization_name?: string; district?: string; created_by_email?: string; reviewed_by_email?: string;
  organization_active?: boolean; organization_status?: string;
}
export interface Stock { blood_group: string; available_units: number; status: 'Normal' | 'Low' | 'Critical'; updated_at: string | null }
export interface Institution {
  id: number; name: string; type: 'bloodbank' | 'hospital'; district: string | null; department: string | null;
  address: string | null; contact_phone: string | null; active_requests: number; pending_requests: number; total_units: number; donations: number;
}
export interface HealthAlert {
  id: number;
  donor_id: number;
  donation_id?: number | null;
  donation_date?: string | null;
  full_name: string;
  phone: string | null;
  subject: string;
  message: string;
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
  sent_by_email: string;
  approved_by_email?: string | null;
  push_status?: string | null;
  created_at: string;
  restriction?: {
    id: number;
    restriction_type: 'temporary_deferral' | 'permanent_deferral';
    reason: string;
    status: 'active' | 'lifted' | 'expired';
    effective_date: string;
    review_date: string | null;
  } | null;
}
export interface BloodCamp {
  id: string;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueName: string;
  venueAddress: string;
  district: string;
  latitude: number;
  longitude: number;
  description: string;
  targetingMode: 'district' | 'radius';
  targetDistrict: string | null;
  radiusKm: number | null;
  flyer: { id: string; fileName: string; mimeType: string } | null;
  status: 'Draft' | 'Published' | 'Cancelled' | 'Completed';
  recipientCount: number;
  publishedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface Snapshot { organizations: Organization[]; accounts: BankAccount[]; overview: Overview; requests: BloodRequest[] }
export function bankCode(bank: Pick<Organization, 'id'>) { return `BL-${String(bank.id).padStart(4, '0')}`; }
export const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export function requestGroupsLabel(request: { blood_group: string; blood_groups?: string[] | null }) { return (request.blood_groups || [request.blood_group]).join(', '); }
export const DISTRICTS = ['Ampara', 'Anuradhapura', 'Badulla', 'Batticaloa', 'Colombo', 'Galle', 'Gampaha', 'Hambantota', 'Jaffna', 'Kalutara', 'Kandy', 'Kegalle', 'Kilinochchi', 'Kurunegala', 'Mannar', 'Matale', 'Matara', 'Monaragala', 'Mullaitivu', 'Nuwara Eliya', 'Polonnaruwa', 'Puttalam', 'Ratnapura', 'Trincomalee', 'Vavuniya'];
export function bankStatus(bank: Organization) { return bank.verification_status === 'approved' ? (bank.is_active ? 'active' : 'suspended') : bank.verification_status; }
