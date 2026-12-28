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
  latitude: number | null;
  longitude: number | null;
  accuracy?: number;
  address?: string;
  trackingToken: string;
  status: 'active' | 'resolved';
  locationAvailable?: boolean;
  notifiedContactsCount: number;
}

export interface SafeWalkSession {
  id: string;
  destination: string;
  startTime: string;
  durationMinutes: number;
  expectedArrivalTime: string;
  status: 'active' | 'completed' | 'overdue' | 'cancelled';
  latitude: number | null;
  longitude: number | null;
  locationAvailable?: boolean;
  trackingToken: string;
}

export interface DeviceLocation {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp: string;
}

export interface UserProfile {
  id?: string;
  name: string;
  phone: string;
  email: string;
  emergencyMessage: string;
  soundAlerts: boolean;
  lastLocation?: DeviceLocation | null;
}

export interface ConfigStatus {
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
}
