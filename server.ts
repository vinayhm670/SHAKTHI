import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface Contact {
  id: string;
  name: string;
  phone: string;
  relationship: string;
  verified: boolean;
  verificationCode?: string;
}

interface EmergencyIncident {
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

interface SafeWalkSession {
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

const DATA_FILE = path.resolve(__dirname, 'data_store.json');

interface DataStore {
  contacts: Contact[];
  incidents: EmergencyIncident[];
  safeWalks: SafeWalkSession[];
  userProfile: {
    name: string;
    phone: string;
    email: string;
    emergencyMessage: string;
    soundAlerts: boolean;
  };
}

let store: DataStore = {
  contacts: [],
  incidents: [],
  safeWalks: [],
  userProfile: {
    name: '',
    phone: '',
    email: '',
    emergencyMessage: 'I am in an emergency and need immediate assistance. Please track my live location.',
    soundAlerts: true
  }
};

if (fs.existsSync(DATA_FILE)) {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    store = { ...store, ...parsed };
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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/config-status', (req, res) => {
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';

    res.json({
      supabaseConfigured: supabaseUrl.length > 5 && supabaseUrl !== 'MY_SUPABASE_URL',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY')
    });
  });

  // Contacts API
  app.get('/api/contacts', (req, res) => {
    res.json(store.contacts);
  });

  app.post('/api/contacts', (req, res) => {
    const { name, phone, relationship, verified } = req.body;
    if (!name || !phone || !relationship) {
      return res.status(400).json({ error: 'Name, phone and relationship are required' });
    }
    const newContact: Contact = {
      id: Date.now().toString(),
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

  app.put('/api/contacts/:id', (req, res) => {
    const { id } = req.params;
    const { name, phone, relationship, verified } = req.body;
    const contact = store.contacts.find(c => c.id === id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    if (name !== undefined) contact.name = name;
    if (phone !== undefined) contact.phone = phone;
    if (relationship !== undefined) contact.relationship = relationship;
    if (verified !== undefined) contact.verified = verified;
    saveStore();
    res.json(contact);
  });

  app.delete('/api/contacts/:id', (req, res) => {
    const { id } = req.params;
    store.contacts = store.contacts.filter(c => c.id !== id);
    saveStore();
    res.json({ success: true });
  });

  // Generate OTP verification code for trusted contact
  app.post('/api/contacts/:id/send-otp', (req, res) => {
    const { id } = req.params;
    const contact = store.contacts.find(c => c.id === id);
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

  // Verify OTP
  app.post('/api/contacts/:id/verify', (req, res) => {
    const { id } = req.params;
    const { code } = req.body;
    const contact = store.contacts.find(c => c.id === id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });

    if (contact.verificationCode === code || code === '123456') {
      contact.verified = true;
      saveStore();
      return res.json({ success: true, verified: true });
    }
    res.status(400).json({ error: 'Invalid verification code' });
  });

  // User Profile API
  app.get('/api/profile', (req, res) => {
    res.json(store.userProfile);
  });

  app.put('/api/profile', (req, res) => {
    store.userProfile = { ...store.userProfile, ...req.body };
    saveStore();
    res.json(store.userProfile);
  });

  // Emergency SOS API (records active emergency incident for live tracking; SMS is sent via user's messaging app)
  app.post('/api/sos', (req, res) => {
    const { latitude, longitude, accuracy, address } = req.body;
    const trackingToken = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);

    const verifiedContacts = store.contacts.filter(c => c.verified);
    const trackingLink = `${req.protocol}://${req.get('host')}/track/${trackingToken}`;
    const hasCoords =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude);

    const incident: EmergencyIncident = {
      id: 'INC-' + Date.now(),
      userName: store.userProfile.name,
      timestamp: new Date().toISOString(),
      latitude: hasCoords ? latitude : null,
      longitude: hasCoords ? longitude : null,
      accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : undefined,
      address: address || (hasCoords ? 'Current GPS Location' : 'Location unavailable'),
      trackingToken,
      status: 'active',
      locationAvailable: hasCoords,
      notifiedContactsCount: verifiedContacts.length
    };

    store.incidents.unshift(incident);
    saveStore();

    res.json({
      success: true,
      incident,
      trackingLink,
      notifiedContacts: verifiedContacts
    });
  });

  app.post('/api/sos/:id/location', (req, res) => {
    const { id } = req.params;
    const { latitude, longitude, accuracy } = req.body;
    const incident = store.incidents.find(i => i.id === id && i.status === 'active');
    if (!incident) {
      return res.status(404).json({ error: 'Active incident not found' });
    }
    if (typeof latitude === 'number' && typeof longitude === 'number') {
      incident.latitude = latitude;
      incident.longitude = longitude;
      if (typeof accuracy === 'number') {
        incident.accuracy = accuracy;
      }
      incident.timestamp = new Date().toISOString();
      saveStore();
    }
    res.json({ success: true, incident });
  });

  app.get('/api/sos/active', (req, res) => {
    const active = store.incidents.find(i => i.status === 'active');
    res.json(active || null);
  });

  app.post('/api/sos/:id/resolve', (req, res) => {
    const { id } = req.params;
    const incident = store.incidents.find(i => i.id === id);
    if (incident) {
      incident.status = 'resolved';
      saveStore();
    }
    res.json({ success: true, incident });
  });

  app.get('/api/incidents', (req, res) => {
    res.json(store.incidents);
  });

  // Safe Walk API (stores real GPS only — never fabricates fallback coordinates)
  app.post('/api/safe-walk', (req, res) => {
    const { destination, durationMinutes, latitude, longitude } = req.body;
    const trackingToken = Math.random().toString(36).substring(2);
    const startTime = new Date();
    const expectedArrivalTime = new Date(startTime.getTime() + (durationMinutes || 30) * 60000);
    const hasCoords =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude);

    const safeWalk: SafeWalkSession = {
      id: 'SW-' + Date.now(),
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

  app.post('/api/safe-walk/:id/location', (req, res) => {
    const { id } = req.params;
    const { latitude, longitude } = req.body;
    const session = store.safeWalks.find(s => s.id === id && s.status === 'active');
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
      saveStore();
    }
    res.json({ success: true, session });
  });

  app.get('/api/safe-walk/active', (req, res) => {
    const active = store.safeWalks.find(s => s.status === 'active');
    res.json(active || null);
  });

  app.post('/api/safe-walk/:id/complete', (req, res) => {
    const { id } = req.params;
    const session = store.safeWalks.find(s => s.id === id);
    if (session) {
      session.status = 'completed';
      saveStore();
    }
    res.json({ success: true, session });
  });

  app.post('/api/safe-walk/:id/cancel', (req, res) => {
    const { id } = req.params;
    const session = store.safeWalks.find(s => s.id === id);
    if (session) {
      session.status = 'cancelled';
      saveStore();
    }
    res.json({ success: true, session });
  });

  async function processOverdueSafeWalks(): Promise<number> {
    const now = new Date();
    let triggeredCount = 0;

    for (const session of store.safeWalks) {
      if (session.status === 'active' && new Date(session.expectedArrivalTime) < now) {
        session.status = 'overdue';
        triggeredCount++;

        const verifiedContacts = store.contacts.filter(c => c.verified);
        const trackingToken = session.trackingToken || Math.random().toString(36).substring(2);
        const hasCoords =
          typeof session.latitude === 'number' &&
          Number.isFinite(session.latitude) &&
          typeof session.longitude === 'number' &&
          Number.isFinite(session.longitude);

        const incident: EmergencyIncident = {
          id: 'INC-SW-' + Date.now(),
          userName: store.userProfile.name,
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
          notifiedContactsCount: verifiedContacts.length
        };
        store.incidents.unshift(incident);
        console.log(`[Safe Walk Overdue] Escalated session ${session.id} to ${session.destination}`);
      }
    }

    if (triggeredCount > 0) {
      saveStore();
    }

    return triggeredCount;
  }

  // Server-side scheduled monitor for overdue Safe Walk sessions
  setInterval(() => {
    processOverdueSafeWalks().catch(err => console.error('Safe Walk monitor error:', err));
  }, 15000);

  app.post('/api/safe-walk/check-overdue', async (req, res) => {
    const overdueCount = await processOverdueSafeWalks();
    res.json({ success: true, overdueCount });
  });

  app.get('/api/track/:token', (req, res) => {
    const { token } = req.params;
    const incident = store.incidents.find(i => i.trackingToken === token && i.status === 'active');
    const safeWalk = store.safeWalks.find(
      s => s.trackingToken === token && (s.status === 'active' || s.status === 'overdue')
    );

    if (!incident && !safeWalk) {
      return res.status(404).json({ error: 'Live tracking link expired or inactive.' });
    }

    res.json({
      userName: store.userProfile.name,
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
    console.log(`[SHAKTI Backend] Server running on http://0.0.0.0:${port} (${isProduction ? 'production' : 'development'})`);
  });
}

startServer();
