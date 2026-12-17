export interface Contact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  verified: boolean;
  verificationCode?: string;
}

export interface EmergencyIncident {
  id: string;
  userName: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  address?: string;
  trackingToken: string;
  status: 'active' | 'resolved';
  smsStatus: 'pending' | 'submitted' | 'delivered' | 'failed' | 'not_configured';
  whatsappStatus: 'pending' | 'submitted' | 'delivered' | 'failed' | 'not_configured';
  notifiedContactsCount: number;
}

export interface SafeWalkSession {
  id: string;
  destination: string;
  startTime: string;
  durationMinutes: number;
  expectedArrivalTime: string;
  status: 'active' | 'completed' | 'overdue' | 'cancelled';
  latitude: number;
  longitude: number;
  trackingToken: string;
}

export interface UserProfile {
  name: string;
  phone: string;
  email: string;
  emergencyMessage: string;
  soundAlerts: boolean;
  msg91AuthKey?: string;
  msg91SenderId?: string;
}

export interface ConfigStatus {
  msg91Configured: boolean;
  whatsappConfigured: boolean;
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
}
