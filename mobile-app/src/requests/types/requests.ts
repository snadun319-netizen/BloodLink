// src/requests/types/requests.ts

export type RequestTabType = 'alerts' | 'active';

export interface RequestAcceptance {
  canAccept?: boolean;
  acceptanceBlockedReason?: string | null;
  nextEligibleDate?: string | null;
}

export interface AlertRequestItem extends RequestAcceptance {
  collectedUnits?: number;
  expiresAt?: string | null;
  status?: string;
  department?: string | null;
  verifiedInstitution?: boolean;
  location?: { latitude: number; longitude: number } | null;
  bloodGroups?: string[];
  id: string;
  hospitalName: string;
  distance: string;
  timeAgo: string;
  bloodGroup: string;
  unitsNeeded: number;
  isUrgent?: boolean;
  priority?: 'Emergency' | 'Urgent' | 'Normal';
  type: 'urgent' | 'standard' | 'scheduled';
  requirementLabel?: string;
  address?: string;
  contactNumber?: string;
  patientCase?: string;
}

export type MissionStepStatus = 'completed' | 'in_progress' | 'upcoming';

export interface MissionStep {
  id: string;
  title: string;
  time?: string;
  status: MissionStepStatus;
  badgeText?: string;
}

export interface ActiveMission {
  bloodGroups?: string[];
  id: string;
  hospitalName: string;
  address?: string;
  location?: { latitude: number; longitude: number } | null;
  unitDepartment: string;
  bloodGroup: string;
  unitsNeeded: number;
  estimatedArrival: string;
  status: string;
  coordinatorName: string;
  coordinatorPhone: string;
  fastPassToken: string;
  steps: MissionStep[];
}

export interface RequestsData {
  donorInitials: string;
  donorName: string;
  unreadAlertsCount: number;
  activeCount: number;
  alerts: AlertRequestItem[];
  activeMission: ActiveMission | null;
  availableAlertsCount?: number;
  unreadNotificationsCount?: number;
  emptyState?: { title: string; message: string; action?: 'profile' | 'active' } | null;
}
