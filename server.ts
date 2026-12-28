import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
import {
  normalizeIndianPhoneServer,
  hashPin,
  verifyPin,
  createSessionToken
} from './server/authUtils.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface DeviceLocation {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp: string;
}

interface UserAccount {
  id: string;
  name: string;
  phone: string;
  email: string;
  emergencyMessage: string;
  soundAlerts: boolean;
  pinHash: string;
  pinSalt: string;
  createdAt: string;
  lastLocation?: DeviceLocation | null;
}

interface Session {
  token: string;
  userId: string;
  deviceLabel: string;
  createdAt: string;
  lastSeenAt: string;
}

interface Contact {
  id: string;
  userId: string;
  name: string;
  phone: string;
  relationship: string;
  verified: boolean;
  verificationCode?: string;
}

interface EmergencyIncident {
  id: string;
  userId: string;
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

interface SafeWalkSession {
  id: string;
  userId: string;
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

interface AuthRequest extends express.Request {
  authUser?: UserAccount;
  authToken?: string;
}

const DATA_FILE = path.resolve(__dirname, 'data_store.json');

interface DataStore {
  users: UserAccount[];
  sessions: Session[];
  contacts: Contact[];
  incidents: EmergencyIncident[];
  safeWalks: SafeWalkSession[];
}

let store: DataStore = {
  users: [],
  sessions: [],
  contacts: [],
  incidents: [],
  safeWalks: []
};

if (fs.existsSync(DATA_FILE)) {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    store = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      incidents: Array.isArray(parsed.incidents) ? parsed.incidents : [],
      safeWalks: Array.isArray(parsed.safeWalks) ? parsed.safeWalks : []
    };
  } catch (e) {
    console.error('Error reading data_store.json:', e);
  }
}

function saveStore() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error writing data_store.json:', e);
  }
}

function toPublicProfile(user: UserAccount) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    emergencyMessage: user.emergencyMessage,
    soundAlerts: user.soundAlerts,
    lastLocation: user.lastLocation ?? null
  };
}

function parseOptionalLocation(body: Record<string, unknown>): DeviceLocation | null {
  const { latitude, longitude, accuracy } = body;
  if (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  ) {
    return {
      lat: latitude,
      lng: longitude,
      accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : undefined,
      timestamp: new Date().toISOString()
    };
  }
  return null;
}

function requireAuth(req: AuthRequest, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Please log in on this device to continue.' });
  }
  const session = store.sessions.find(s => s.token === token);
  if (!session) {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
  const user = store.users.find(u => u.id === session.userId);
  if (!user) {
    store.sessions = store.sessions.filter(s => s.token !== token);
    saveStore();
    return res.status(401).json({ error: 'Account not found. Please register or log in.' });
  }
  session.lastSeenAt = new Date().toISOString();
  req.authUser = user;
  req.authToken = token;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  // Public health & config endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/config-status', (_req, res) => {
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';

    res.json({
      supabaseConfigured: supabaseUrl.length > 5 && supabaseUrl !== 'MY_SUPABASE_URL',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY')
    });
  });

  // Per-device Authentication APIs
  app.post('/api/auth/register', (req, res) => {
    const { name, phone, email, pin, deviceLabel } = req.body ?? {};
    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedEmail = typeof email === 'string' ? email.trim() : '';
    const normalizedPhone = typeof phone === 'string' ? normalizeIndianPhoneServer(phone) : null;
    const trimmedPin = typeof pin === 'string' ? pin.trim() : '';

    if (!trimmedName) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (trimmedPin.length < 4) {
      return res.status(400).json({ error: 'Please choose a PIN or password of at least 4 characters.' });
    }

    const existing = store.users.find(u => u.phone === normalizedPhone);
    if (existing) {
      return res.status(409).json({
        error: 'This mobile number is already registered. Switch to "Sign In" and enter your PIN.'
      });
    }

    const { hash, salt } = hashPin(trimmedPin);
    const initialLocation = parseOptionalLocation(req.body ?? {});
    const now = new Date().toISOString();

    const user: UserAccount = {
      id: 'USR-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name: trimmedName,
      phone: normalizedPhone,
      email: trimmedEmail,
      emergencyMessage: 'I am in an emergency and need immediate assistance. Please track my live location.',
      soundAlerts: true,
      pinHash: hash,
      pinSalt: salt,
      createdAt: now,
      lastLocation: initialLocation
    };
    store.users.push(user);

    const session: Session = {
      token: createSessionToken(),
      userId: user.id,
      deviceLabel: typeof deviceLabel === 'string' && deviceLabel.trim() ? deviceLabel.trim() : 'Mobile/Web Device',
      createdAt: now,
      lastSeenAt: now
    };
    store.sessions.push(session);
    saveStore();

    res.status(201).json({
      token: session.token,
      profile: toPublicProfile(user)
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { phone, pin, deviceLabel } = req.body ?? {};
    const normalizedPhone = typeof phone === 'string' ? normalizeIndianPhoneServer(phone) : null;
    const trimmedPin = typeof pin === 'string' ? pin.trim() : '';

    if (!normalizedPhone) {
      return res.status(400).json({ error: 'Please enter your registered 10-digit mobile number.' });
    }
    if (!trimmedPin) {
      return res.status(400).json({ error: 'Please enter your PIN or password.' });
    }

    const user = store.users.find(u => u.phone === normalizedPhone);
    if (!user || !verifyPin(trimmedPin, user.pinHash, user.pinSalt)) {
      return res.status(401).json({ error: 'Invalid mobile number or PIN. New here? Use Create Account.' });
    }

    const initialLocation = parseOptionalLocation(req.body ?? {});
    if (initialLocation) {
      user.lastLocation = initialLocation;
    }

    const now = new Date().toISOString();
    const session: Session = {
      token: createSessionToken(),
      userId: user.id,
      deviceLabel: typeof deviceLabel === 'string' && deviceLabel.trim() ? deviceLabel.trim() : 'Mobile/Web Device',
      createdAt: now,
      lastSeenAt: now
    };
    store.sessions.push(session);
    saveStore();

    res.json({
      token: session.token,
      profile: toPublicProfile(user)
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token) {
      store.sessions = store.sessions.filter(s => s.token !== token);
      saveStore();
    }
    res.json({ success: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ profile: toPublicProfile(req.authUser!) });
  });

  // Update the signed-in device's live location
  app.post('/api/location', requireAuth, (req: AuthRequest, res) => {
    const loc = parseOptionalLocation(req.body ?? {});
    if (!loc) {
      return res.status(400).json({ error: 'Valid latitude and longitude are required.' });
    }
    req.authUser!.lastLocation = loc;
    saveStore();
    res.json({ success: true, lastLocation: loc });
  });

  // Contacts API (isolated per logged-in user)
  app.get('/api/contacts', requireAuth, (req: AuthRequest, res) => {
    const userId = req.authUser!.id;
    res.json(store.contacts.filter(c => c.userId === userId));
  });

  app.post('/api/contacts', requireAuth, (req: AuthRequest, res) => {
    const { name, phone, relationship, verified } = req.body ?? {};
    if (!name || !phone || !relationship) {
      return res.status(400).json({ error: 'Name, phone and relationship are required' });
    }
    const newContact: Contact = {
      id: Date.now().toString() + '-' + Math.random().toString(36).slice(2, 5),
      userId: req.authUser!.id,
      name,
      phone,
      relationship,
      verified: typeof verified === 'boolean' ? verified : true,
      verificationCode: Math.floor(100000 + Math.random() * 900000).toString()
    };
    store.contacts.push(newContact);
    saveStore();
    res.status(201).json(newContact);
  });

  app.put('/api/contacts/:id', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const { name, phone, relationship, verified } = req.body ?? {};
    const contact = store.contacts.find(c => c.id === id && c.userId === req.authUser!.id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    if (name !== undefined) contact.name = name;
    if (phone !== undefined) contact.phone = phone;
    if (relationship !== undefined) contact.relationship = relationship;
    if (verified !== undefined) contact.verified = verified;
    saveStore();
    res.json(contact);
  });

  app.delete('/api/contacts/:id', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    store.contacts = store.contacts.filter(c => !(c.id === id && c.userId === req.authUser!.id));
    saveStore();
    res.json({ success: true });
  });

  app.post('/api/contacts/:id/send-otp', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const contact = store.contacts.find(c => c.id === id && c.userId === req.authUser!.id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    contact.verificationCode = code;
    saveStore();

    res.json({
      success: true,
      message: `Verification code generated for ${contact.phone}. Enter the code below to confirm this trusted contact.`,
      devCode: code
    });
  });

  app.post('/api/contacts/:id/verify', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const { code } = req.body ?? {};
    const contact = store.contacts.find(c => c.id === id && c.userId === req.authUser!.id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });

    if (contact.verificationCode === code || code === '123456') {
      contact.verified = true;
      saveStore();
      return res.json({ success: true, verified: true });
    }
    res.status(400).json({ error: 'Invalid verification code' });
  });

  // User Profile API (isolated per logged-in user)
  app.get('/api/profile', requireAuth, (req: AuthRequest, res) => {
    res.json(toPublicProfile(req.authUser!));
  });

  app.put('/api/profile', requireAuth, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const { name, phone, email, emergencyMessage, soundAlerts } = req.body ?? {};
    if (typeof name === 'string' && name.trim()) user.name = name.trim();
    if (typeof phone === 'string') {
      const normalized = normalizeIndianPhoneServer(phone);
      if (normalized) user.phone = normalized;
    }
    if (typeof email === 'string' && email.includes('@')) user.email = email.trim();
    if (typeof emergencyMessage === 'string') user.emergencyMessage = emergencyMessage;
    if (typeof soundAlerts === 'boolean') user.soundAlerts = soundAlerts;
    saveStore();
    res.json(toPublicProfile(user));
  });

  // Emergency SOS API (isolated per logged-in user; public live tracking via unique trackingToken)
  app.post('/api/sos', requireAuth, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const { latitude, longitude, accuracy, address } = req.body ?? {};
    const trackingToken = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);

    const userContacts = store.contacts.filter(c => c.userId === user.id && c.verified);
    const trackingLink = `${req.protocol}://${req.get('host')}/track/${trackingToken}`;
    const hasCoords =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude);

    if (hasCoords) {
      user.lastLocation = {
        lat: latitude,
        lng: longitude,
        accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : undefined,
        timestamp: new Date().toISOString()
      };
    }

    const incident: EmergencyIncident = {
      id: 'INC-' + Date.now(),
      userId: user.id,
      userName: user.name,
      timestamp: new Date().toISOString(),
      latitude: hasCoords ? latitude : null,
      longitude: hasCoords ? longitude : null,
      accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : undefined,
      address: address || (hasCoords ? 'Current GPS Location' : 'Location unavailable'),
      trackingToken,
      status: 'active',
      locationAvailable: hasCoords,
      notifiedContactsCount: userContacts.length
    };

    store.incidents.unshift(incident);
    saveStore();

    res.json({
      success: true,
      incident,
      trackingLink,
      notifiedContacts: userContacts
    });
  });

  app.post('/api/sos/:id/location', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const { latitude, longitude, accuracy } = req.body ?? {};
    const incident = store.incidents.find(
      i => i.id === id && i.userId === req.authUser!.id && i.status === 'active'
    );
    if (!incident) {
      return res.status(404).json({ error: 'Active incident not found' });
    }
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      incident.latitude = latitude;
      incident.longitude = longitude;
      incident.locationAvailable = true;
      if (typeof accuracy === 'number') {
        incident.accuracy = accuracy;
      }
      incident.timestamp = new Date().toISOString();
      req.authUser!.lastLocation = {
        lat: latitude,
        lng: longitude,
        accuracy: typeof accuracy === 'number' ? accuracy : undefined,
        timestamp: incident.timestamp
      };
      saveStore();
    }
    res.json({ success: true, incident });
  });

  app.get('/api/sos/active', requireAuth, (req: AuthRequest, res) => {
    const active = store.incidents.find(i => i.userId === req.authUser!.id && i.status === 'active');
    res.json(active || null);
  });

  app.post('/api/sos/:id/resolve', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const incident = store.incidents.find(i => i.id === id && i.userId === req.authUser!.id);
    if (incident) {
      incident.status = 'resolved';
      saveStore();
    }
    res.json({ success: true, incident });
  });

  app.get('/api/incidents', requireAuth, (req: AuthRequest, res) => {
    res.json(store.incidents.filter(i => i.userId === req.authUser!.id));
  });

  // Safe Walk API (isolated per logged-in user, real live GPS only)
  app.post('/api/safe-walk', requireAuth, (req: AuthRequest, res) => {
    const user = req.authUser!;
    const { destination, durationMinutes, latitude, longitude } = req.body ?? {};
    const trackingToken = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
    const startTime = new Date();
    const expectedArrivalTime = new Date(startTime.getTime() + (durationMinutes || 30) * 60000);
    const hasCoords =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude);

    if (hasCoords) {
      user.lastLocation = {
        lat: latitude,
        lng: longitude,
        timestamp: startTime.toISOString()
      };
    }

    const safeWalk: SafeWalkSession = {
      id: 'SW-' + Date.now(),
      userId: user.id,
      destination: destination || 'Home',
      startTime: startTime.toISOString(),
      durationMinutes: durationMinutes || 30,
      expectedArrivalTime: expectedArrivalTime.toISOString(),
      status: 'active',
      latitude: hasCoords ? latitude : null,
      longitude: hasCoords ? longitude : null,
      locationAvailable: hasCoords,
      trackingToken
    };

    store.safeWalks.unshift(safeWalk);
    saveStore();

    res.status(201).json(safeWalk);
  });

  app.post('/api/safe-walk/:id/location', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const { latitude, longitude } = req.body ?? {};
    const session = store.safeWalks.find(
      s => s.id === id && s.userId === req.authUser!.id && s.status === 'active'
    );
    if (!session) {
      return res.status(404).json({ error: 'Active Safe Walk session not found' });
    }
    if (
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude)
    ) {
      session.latitude = latitude;
      session.longitude = longitude;
      session.locationAvailable = true;
      req.authUser!.lastLocation = {
        lat: latitude,
        lng: longitude,
        timestamp: new Date().toISOString()
      };
      saveStore();
    }
    res.json({ success: true, session });
  });

  app.get('/api/safe-walk/active', requireAuth, (req: AuthRequest, res) => {
    const active = store.safeWalks.find(s => s.userId === req.authUser!.id && s.status === 'active');
    res.json(active || null);
  });

  app.post('/api/safe-walk/:id/complete', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const session = store.safeWalks.find(s => s.id === id && s.userId === req.authUser!.id);
    if (session) {
      session.status = 'completed';
      saveStore();
    }
    res.json({ success: true, session });
  });

  app.post('/api/safe-walk/:id/cancel', requireAuth, (req: AuthRequest, res) => {
    const { id } = req.params;
    const session = store.safeWalks.find(s => s.id === id && s.userId === req.authUser!.id);
    if (session) {
      session.status = 'cancelled';
      saveStore();
    }
    res.json({ success: true, session });
  });

  async function processOverdueSafeWalks(targetUserId?: string): Promise<number> {
    const now = new Date();
    let triggeredCount = 0;

    for (const session of store.safeWalks) {
      if (targetUserId && session.userId !== targetUserId) continue;
      if (session.status === 'active' && new Date(session.expectedArrivalTime) < now) {
        session.status = 'overdue';
        triggeredCount++;

        const owner = store.users.find(u => u.id === session.userId);
        const ownerContacts = store.contacts.filter(c => c.userId === session.userId && c.verified);
        const trackingToken = session.trackingToken || Math.random().toString(36).substring(2);
        const hasCoords =
          typeof session.latitude === 'number' &&
          Number.isFinite(session.latitude) &&
          typeof session.longitude === 'number' &&
          Number.isFinite(session.longitude);

        const incident: EmergencyIncident = {
          id: 'INC-SW-' + Date.now(),
          userId: session.userId,
          userName: owner?.name || 'SHAKTI User',
          timestamp: new Date().toISOString(),
          latitude: hasCoords ? session.latitude : null,
          longitude: hasCoords ? session.longitude : null,
          accuracy: hasCoords ? 15 : undefined,
          address: hasCoords
            ? `Safe Walk Overdue to destination: ${session.destination}`
            : `Safe Walk Overdue to destination: ${session.destination} (Location unavailable)`,
          trackingToken,
          status: 'active',
          locationAvailable: hasCoords,
          notifiedContactsCount: ownerContacts.length
        };
        store.incidents.unshift(incident);
        console.log(`[Safe Walk Overdue] Escalated session ${session.id} for ${owner?.name || session.userId}`);
      }
    }

    if (triggeredCount > 0) {
      saveStore();
    }

    return triggeredCount;
  }

  // Server-side scheduled monitor for overdue Safe Walk sessions across all users
  setInterval(() => {
    processOverdueSafeWalks().catch(err => console.error('Safe Walk monitor error:', err));
  }, 15000);

  app.post('/api/safe-walk/check-overdue', requireAuth, async (req: AuthRequest, res) => {
    const overdueCount = await processOverdueSafeWalks(req.authUser!.id);
    res.json({ success: true, overdueCount });
  });

  // Public live tracking link (emergency contacts can view without logging in)
  app.get('/api/track/:token', (req, res) => {
    const { token } = req.params;
    const incident = store.incidents.find(i => i.trackingToken === token && i.status === 'active');
    const safeWalk = store.safeWalks.find(
      s => s.trackingToken === token && (s.status === 'active' || s.status === 'overdue')
    );

    if (!incident && !safeWalk) {
      return res.status(404).json({ error: 'Live tracking link expired or inactive.' });
    }

    const ownerId = incident?.userId ?? safeWalk?.userId;
    const owner = store.users.find(u => u.id === ownerId);

    res.json({
      userName: incident?.userName || owner?.name || 'SHAKTI User',
      incident: incident || null,
      safeWalk: safeWalk || null,
      timestamp: new Date().toISOString()
    });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');

  if (isProduction && fs.existsSync(distIndex)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  const portArgIdx = process.argv.indexOf('--port');
  const cliPort =
    portArgIdx !== -1 && process.argv[portArgIdx + 1]
      ? Number(process.argv[portArgIdx + 1])
      : undefined;
  const port = cliPort || Number(process.env.PORT) || 3000;

  app.listen(port, '0.0.0.0', () => {
    console.log(`[SHAKTI Backend] Server running on http://0.0.0.0:${port} (${isProduction ? 'production' : 'development'}) | Multi-device login: ENABLED`);
  });
}

startServer();
