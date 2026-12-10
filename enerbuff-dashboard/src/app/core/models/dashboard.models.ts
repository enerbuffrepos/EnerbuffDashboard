export interface Staff {
  id: string;
  email: string;
  role: 'admin';
}
export type EmailOtpPurpose = 'register' | 'reset';
export interface EmailOtpChallenge {
  challengeId: string;
  expiresInSeconds: number;
  retryAfterSeconds: number;
  message: string;
}
export interface EmailOtpVerification {
  verificationToken: string;
  expiresInSeconds: number;
}
export interface Organization {
  id: string;
  name: string;
  initials: string;
  consumer: string;
  city: string;
  industry: string;
  status: 'Approved' | 'Pending' | 'Rejected';
  setup: number;
  capacity: number;
  commitment: number | null;
  smartMeterConnected?: boolean;
  email?: string | null;
  joined: string;
  color: string;
}
export interface User {
  id: string;
  userId: string;
  name: string;
  initials: string;
  phone: string;
  organizationId: string;
  role: string;
  status: 'Approved' | 'Pending' | 'Revoked' | 'Rejected';
  joined: string;
  lastLogin: string;
  lastLoginAt: string | null;
}
export interface Approval {
  id: string;
  organizationId: string;
  name: string;
  type: 'Organization' | 'Member access';
  requested: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  role: string;
}
export interface Activity {
  id: string;
  title: string;
  detail: string;
  time: string;
  createdAt: string;
  kind: string;
}
export interface DrEventOrganizationHistory {
  invitationId: string;
  organizationId: string;
  name: string;
  consumer: string;
  requestedReductionKw: number | null;
  declaredFlexibleLoadKw: number | null;
  status: 'accepted' | 'declined' | 'pending';
  commitment: number | null;
  modified: boolean;
  responder: string | null;
  respondedAt: string | null;
  timeline: {
    id: string;
    status: 'accepted' | 'declined';
    commitment: number | null;
    actor: string;
    at: string;
  }[];
}
export interface DrEventHistory {
  revision?: number;
  id: string;
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  triggeredAt: string;
  triggeredBy: string;
  targetCount: number;
  removedInvitations: number;
  acceptedCount: number;
  modifiedCount: number;
  declinedCount: number;
  pendingCount: number;
  organizations: DrEventOrganizationHistory[];
}
export interface DrEventHistoryPage {
  events: DrEventHistory[];
  nextCursor: string | null;
}
export interface DrEventInput {
  requestId: string;
  organizationIds: string[];
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  timeZone: 'Asia/Kolkata';
}
export interface DrEventResult {
  eventId: string;
  organizationCount: number;
  notificationCount: number;
}
export interface Ticket {
  id: string;
  kind: 'complaint' | 'deletion' | 'profile';
  title: string;
  organizationId: string | null;
  requester: string;
  priority: string;
  details: string;
  status: 'Open' | 'In progress' | 'Resolved';
  date: string;
  editable: boolean;
}
export interface SeriesDay {
  date: string;
  registrations: number;
  logins: number;
}
export interface Snapshot {
  organizations: Organization[];
  users: User[];
  approvals: Approval[];
  activities: Activity[];
  tickets: Ticket[];
  notifications: Activity[];
  unread: number;
  series: SeriesDay[];
  summary: {
    uniqueUsers: number;
    memberships: number;
    signedInToday: number;
    successfulLoginsToday: number;
  };
  generatedAt: string;
  loginTrackingStartedAt: string | null;
}
