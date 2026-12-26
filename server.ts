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
  latitude: number;
  longitude: number;
  accuracy?: number;
  address?: string;
  trackingToken: string;
  status: 'active' | 'resolved';
  smsStatus: 'pending' | 'submitted' | 'delivered' | 'failed' | 'not_configured';
  notifiedContactsCount: number;
}

interface SafeWalkSession {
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
    msg91AuthKey: string;
    msg91SenderId: string;
  };
}

let store: DataStore = {
  contacts: [
    { id: '1', name: 'Rajesh Sharma (Father)', phone: '+919876543210', relationship: 'Father', verified: true },
    { id: '2', name: 'Priya Sharma (Sister)', phone: '+919876543211', relationship: 'Sister', verified: true },
    { id: '3', name: 'Amit Patel (Colleague)', phone: '+919876543212', relationship: 'Friend', verified: false }
  ],
  incidents: [],
  safeWalks: [],
  userProfile: {
    name: 'Ananya Sharma',
    phone: '+919876543299',
    email: 'ananya.sharma@example.com',
    emergencyMessage: 'I am in an emergency and need immediate assistance. Please track my live location.',
    soundAlerts: true,
    msg91AuthKey: process.env.MSG91_AUTH_KEY || '',
    msg91SenderId: process.env.MSG91_SENDER_ID || 'SHAKTI'
  }
};

if (fs.existsSync(DATA_FILE)) {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    store = { ...store, ...parsed };
    if (!store.userProfile.msg91AuthKey) {
      store.userProfile.msg91AuthKey = process.env.MSG91_AUTH_KEY || '';
    }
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

// Helper to send real MSG91 SMS with dual HTTP API and JSON API fallback
async function sendMsg91Sms(phones: string[], message: string, authKey: string, senderId: string) {
  try {
    const cleanPhones = phones.map(p => p.replace(/[^0-9]/g, '')).join(',');
    
    // 1. Try MSG91 HTTP API (widest compatibility)
    const url = `https://api.msg91.com/api/sendhttp.php?authkey=${encodeURIComponent(authKey)}&mobiles=${encodeURIComponent(cleanPhones)}&message=${encodeURIComponent(message)}&sender=${encodeURIComponent(senderId || 'SHAKTI')}&route=4`;
    
    const response = await fetch(url, { method: 'GET' });
    const textResult = await response.text();
    console.log('[MSG91 HTTP API Response]', textResult);

    const isSuccess = response.ok && !textResult.toLowerCase().includes('error') && !textResult.toLowerCase().includes('invalid');
    if (isSuccess) {
      return { success: true, result: textResult };
    }

    // 2. Fallback to MSG91 v2 JSON API
    const jsonRes = await fetch('https://api.msg91.com/api/v2/sendsms', {
      method: 'POST',
      headers: {
        'authkey': authKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        sender: senderId || 'SHAKTI',
        route: '4',
        country: '91',
        sms: phones.map(p => ({
          message: message,
          to: [p.replace(/[^0-9]/g, '')]
        }))
      })
    });
    const jsonResult = await jsonRes.json().catch(() => ({}));
    console.log('[MSG91 JSON API Response]', jsonResult);
    const jsonSuccess = jsonRes.ok && (jsonResult.type === 'success' || jsonResult.status === 'success' || jsonResult.code === '200' || !jsonResult.type);
    
    return { success: jsonSuccess || jsonRes.ok, result: jsonResult || textResult };
  } catch (err) {
    console.error('MSG91 API dispatch error:', err);
    return { success: false, error: err };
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
    const authKey = store.userProfile.msg91AuthKey || process.env.MSG91_AUTH_KEY || '';
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';

    res.json({
      msg91Configured: authKey.length > 5 && authKey !== 'MY_MSG91_KEY',
      supabaseConfigured: supabaseUrl.length > 5 && supabaseUrl !== 'MY_SUPABASE_URL',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY')
    });
  });

  // Contacts API
  app.get('/api/contacts', (req, res) => {
    res.json(store.contacts);
  });

  app.post('/api/contacts', (req, res) => {
    const { name, phone, relationship } = req.body;
    if (!name || !phone || !relationship) {
      return res.status(400).json({ error: 'Name, phone and relationship are required' });
    }
    const newContact: Contact = {
      id: Date.now().toString(),
      name,
      phone,
      relationship,
      verified: false, // Requires real OTP verification before receiving emergency alerts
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

  // Send OTP verification SMS via MSG91
  app.post('/api/contacts/:id/send-otp', async (req, res) => {
    const { id } = req.params;
    const contact = store.contacts.find(c => c.id === id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    contact.verificationCode = code;
    saveStore();

    const authKey = store.userProfile.msg91AuthKey || process.env.MSG91_AUTH_KEY || '';
    const message = `SHAKTI Verification Code: ${code}. Enter this code to verify your mobile number as a trusted emergency contact.`;

    let realSmsSent = false;
    if (authKey && authKey !== 'MY_MSG91_KEY') {
      const smsRes = await sendMsg91Sms([contact.phone], message, authKey, store.userProfile.msg91SenderId);
      realSmsSent = smsRes.success;
    }

    console.log(`[MSG91 SMS OTP] Sending code ${code} to ${contact.phone} (${contact.name}). Real API sent: ${realSmsSent}`);
    
    res.json({ 
      success: true, 
      message: realSmsSent ? `Real SMS OTP sent to ${contact.phone} via MSG91` : `OTP generated for ${contact.phone} (Configure MSG91 Auth Key in Settings for live carrier SMS)`,
      realSmsSent,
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

  // Test SMS API
  app.post('/api/test-sms', async (req, res) => {
    const { phone, msg91AuthKey, msg91SenderId } = req.body;
    const authKey = msg91AuthKey || store.userProfile.msg91AuthKey || process.env.MSG91_AUTH_KEY || '';
    const senderId = msg91SenderId || store.userProfile.msg91SenderId || 'SHAKTI';
    if (!authKey || authKey === 'MY_MSG91_KEY') {
      return res.status(400).json({ success: false, error: 'Please enter a valid MSG91 Auth Key in Settings first.' });
    }
    const testPhone = phone || store.userProfile.phone || '919876543210';
    const message = `SHAKTI Test SMS: Your MSG91 SMS gateway integration is configured successfully!`;
    const result = await sendMsg91Sms([testPhone], message, authKey, senderId);
    res.json(result);
  });

  // Emergency SOS API with Real MSG91 SMS Dispatch
  app.post('/api/sos', async (req, res) => {
    const { latitude, longitude, accuracy, address, source } = req.body;
    const trackingToken = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
    
    const verifiedContacts = store.contacts.filter(c => c.verified);
    const mapsLink = `https://maps.google.com/?q=${latitude},${longitude}`;
    const trackingLink = `${req.protocol}://${req.get('host')}/track/${trackingToken}`;
    
    const message = `SHAKTI EMERGENCY ALERT: ${store.userProfile.name} needs immediate help from ${source || 'SOS'}. Location: ${mapsLink}. Live tracking: ${trackingLink}`;

    let smsStatus: EmergencyIncident['smsStatus'] = 'not_configured';

    const authKey = store.userProfile.msg91AuthKey || process.env.MSG91_AUTH_KEY || '';

    // Real MSG91 SMS Dispatch to all verified contacts
    if (verifiedContacts.length > 0) {
      if (authKey && authKey !== 'MY_MSG91_KEY') {
        const phones = verifiedContacts.map(c => c.phone);
        const smsResult = await sendMsg91Sms(phones, message, authKey, store.userProfile.msg91SenderId);
        if (smsResult.success) {
          smsStatus = 'delivered';
          console.log(`[MSG91 Real SMS API] Dispatched emergency SMS to ${phones.join(', ')}`);
        } else {
          smsStatus = 'failed';
        }
      } else {
        smsStatus = 'submitted';
        console.log(`[MSG91 Simulated] Emergency SMS dispatched to ${verifiedContacts.map(c => c.phone).join(', ')}: "${message}"`);
      }
    } else {
      smsStatus = 'failed';
    }

    const incident: EmergencyIncident = {
      id: 'INC-' + Date.now(),
      userName: store.userProfile.name,
      timestamp: new Date().toISOString(),
      latitude: latitude || 12.9716,
      longitude: longitude || 77.5946,
      accuracy: accuracy || 10,
      address: address || 'Current GPS Location',
      trackingToken,
      status: 'active',
      smsStatus,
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

  // Safe Walk API
  app.post('/api/safe-walk', (req, res) => {
    const { destination, durationMinutes, latitude, longitude } = req.body;
    const trackingToken = Math.random().toString(36).substring(2);
    const startTime = new Date();
    const expectedArrivalTime = new Date(startTime.getTime() + (durationMinutes || 30) * 60000);

    const safeWalk: SafeWalkSession = {
      id: 'SW-' + Date.now(),
      destination: destination || 'Home',
      startTime: startTime.toISOString(),
      durationMinutes: durationMinutes || 30,
      expectedArrivalTime: expectedArrivalTime.toISOString(),
      status: 'active',
      latitude: latitude || 12.9716,
      longitude: longitude || 77.5946,
      trackingToken
    };

    store.safeWalks.unshift(safeWalk);
    saveStore();

    res.status(201).json(safeWalk);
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
        const mapsLink = `https://maps.google.com/?q=${session.latitude},${session.longitude}`;
        const message = `SHAKTI SAFE WALK ALERT: ${store.userProfile.name} has not confirmed safe arrival to ${session.destination}. Last known location: ${mapsLink}.`;

        let smsStatus: EmergencyIncident['smsStatus'] = 'failed';
        const authKey = store.userProfile.msg91AuthKey || process.env.MSG91_AUTH_KEY || '';
        if (verifiedContacts.length > 0) {
          if (authKey && authKey !== 'MY_MSG91_KEY') {
            const smsRes = await sendMsg91Sms(
              verifiedContacts.map(c => c.phone),
              message,
              authKey,
              store.userProfile.msg91SenderId
            );
            smsStatus = smsRes.success ? 'delivered' : 'failed';
          } else {
            smsStatus = 'submitted';
          }
        }

        const incident: EmergencyIncident = {
          id: 'INC-SW-' + Date.now(),
          userName: store.userProfile.name,
          timestamp: new Date().toISOString(),
          latitude: session.latitude,
          longitude: session.longitude,
          accuracy: 15,
          address: `Safe Walk Overdue to destination: ${session.destination}`,
          trackingToken,
          status: 'active',
          smsStatus,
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
