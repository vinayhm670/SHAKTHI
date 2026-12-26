import React, { useState, useEffect } from 'react';
import { User, Phone, Shield, CheckCircle, Trash2, Edit2, Plus, Key, Bell, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { Contact, UserProfile, ConfigStatus } from '../types';
import { playClickSound } from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsProps {
  userProfile: UserProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  contacts: Contact[];
  onRefreshContacts: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  userProfile,
  setUserProfile,
  contacts,
  onRefreshContacts
}) => {
  const [profileForm, setProfileForm] = useState(userProfile);
  const [configStatus, setConfigStatus] = useState<ConfigStatus | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  // New Contact form state
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactRelationship, setNewContactRelationship] = useState('Family');
  const [showAddContact, setShowAddContact] = useState(false);

  // OTP verification modal state
  const [verifyingContactId, setVerifyingContactId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [otpMessage, setOtpMessage] = useState('');
  const [otpError, setOtpError] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [testSmsStatus, setTestSmsStatus] = useState<string | null>(null);
  const [testSmsLoading, setTestSmsLoading] = useState(false);

  const handleTestSms = async () => {
    playClickSound();
    setTestSmsLoading(true);
    setTestSmsStatus(null);
    try {
      const res = await fetch('/api/test-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: profileForm.phone,
          msg91AuthKey: profileForm.msg91AuthKey,
          msg91SenderId: profileForm.msg91SenderId
        })
      });
      const data = await res.json();
      if (data.success) {
        setTestSmsStatus('✓ Test SMS sent successfully to your mobile via MSG91!');
      } else {
        setTestSmsStatus(`✗ MSG91 Error: ${data.error || JSON.stringify(data.result)}`);
      }
    } catch (e) {
      setTestSmsStatus('✗ Failed to connect to SMS API.');
    } finally {
      setTestSmsLoading(false);
    }
  };

  useEffect(() => {
    setProfileForm(userProfile);
  }, [userProfile]);

  useEffect(() => {
    fetch('/api/config-status')
      .then(res => res.json())
      .then(data => setConfigStatus(data))
      .catch(e => console.error(e));
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    playClickSound();
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileForm)
      });
      const updated = await res.json();
      setUserProfile(updated);
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 2500);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName || !newContactPhone) return;
    playClickSound();

    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newContactName,
          phone: newContactPhone,
          relationship: newContactRelationship
        })
      });
      if (res.ok) {
        setNewContactName('');
        setNewContactPhone('');
        setShowAddContact(false);
        onRefreshContacts();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteContact = async (id: string) => {
    playClickSound();
    try {
      await fetch(`/api/contacts/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onRefreshContacts();
    } catch (e) {
      console.error(e);
    }
  };

  const handleSendOtp = async (contactId: string) => {
    playClickSound();
    setOtpError('');
    try {
      const res = await fetch(`/api/contacts/${contactId}/send-otp`, { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setVerifyingContactId(contactId);
        setOtpMessage(data.message || 'OTP sent successfully via MSG91 SMS.');
        if (data.devCode) {
          setDevOtpHint(`[Dev Mode Verification Code]: ${data.devCode}`);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleVerifyOtp = async (contactId: string) => {
    playClickSound();
    setOtpError('');
    try {
      const res = await fetch(`/api/contacts/${contactId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: otpCode })
      });
      const data = await res.json();
      if (data.success) {
        setVerifyingContactId(null);
        setOtpCode('');
        setDevOtpHint('');
        setOtpError('');
        onRefreshContacts();
      } else {
        setOtpError(data.error || 'Invalid verification code');
      }
    } catch (e) {
      console.error(e);
      setOtpError('Failed to verify code. Please try again.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 pb-24 md:pb-12">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-[#DCE7F2] flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-sm font-semibold text-[#1769AA] bg-[#EAF4FF] px-3 py-1 rounded-full">
              Configuration & Contacts
            </span>
          </div>
          <h1 className="text-2xl font-bold text-[#123B63] mt-1">Platform Settings</h1>
          <p className="text-sm text-[#718096]">
            Manage your profile, trusted contacts, verification, and emergency notification integrations.
          </p>
        </div>
      </div>

      <PWAInstallButton variant="card" />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Trusted Contacts Management */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold text-[#123B63]">Trusted Contacts</h2>
                <p className="text-xs text-[#718096]">Only verified contacts receive emergency SMS and WhatsApp alerts.</p>
              </div>
              <button
                onClick={() => { playClickSound(); setShowAddContact(!showAddContact); }}
                className="bg-[#1769AA] hover:bg-[#123B63] text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center space-x-1.5 shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Contact</span>
              </button>
            </div>

            {/* Add Contact Form Drawer */}
            {showAddContact && (
              <form onSubmit={handleAddContact} className="bg-[#F5F9FF] p-5 rounded-2xl border border-[#DCE7F2] space-y-4 animate-fade-in">
                <h3 className="font-bold text-sm text-[#123B63]">New Trusted Contact</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-[#718096]">Full Name</label>
                    <input
                      type="text"
                      required
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      placeholder="e.g. Rajesh Sharma"
                      className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#718096]">Mobile Number (with country code)</label>
                    <input
                      type="tel"
                      required
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#718096]">Relationship</label>
                  <select
                    value={newContactRelationship}
                    onChange={(e) => setNewContactRelationship(e.target.value)}
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Sister">Sister</option>
                    <option value="Brother">Brother</option>
                    <option value="Spouse">Spouse / Partner</option>
                    <option value="Friend">Friend</option>
                    <option value="Colleague">Colleague</option>
                  </select>
                </div>
                <div className="flex justify-end space-x-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddContact(false)}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-[#718096] bg-white border border-[#DCE7F2]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#1769AA] hover:bg-[#123B63]"
                  >
                    Save & Send Verification
                  </button>
                </div>
              </form>
            )}

            {/* Contacts List */}
            <div className="space-y-3">
              {contacts.map((contact) => (
                <div key={contact.id} className="p-4 bg-[#F5F9FF] rounded-2xl border border-[#DCE7F2] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-[#123B63]">{contact.name}</span>
                      <span className="text-xs bg-[#EAF4FF] text-[#1769AA] px-2 py-0.5 rounded-full font-semibold">
                        {contact.relationship}
                      </span>
                    </div>
                    <p className="text-xs text-[#718096] mt-0.5">{contact.phone}</p>
                  </div>

                  <div className="flex items-center space-x-2 w-full sm:w-auto justify-end">
                    {contact.verified ? (
                      <span className="flex items-center text-xs font-semibold text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                        <CheckCircle className="w-3.5 h-3.5 mr-1" /> Verified
                      </span>
                    ) : (
                      <button
                        onClick={() => handleSendOtp(contact.id)}
                        className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                      >
                        Verify via OTP
                      </button>
                    )}

                    {confirmDeleteId === contact.id ? (
                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteContact(contact.id)}
                          className="bg-[#E53945] hover:bg-[#c62828] text-white px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="bg-gray-200 hover:bg-gray-300 text-[#123B63] px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Delete ${contact.name}`}
                        onClick={() => {
                          playClickSound();
                          setConfirmDeleteId(contact.id);
                        }}
                        className="p-2 text-[#718096] hover:text-[#E53945] hover:bg-red-50 rounded-xl transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* OTP Verification Modal */}
            {verifyingContactId && (
              <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-xl border border-[#DCE7F2]">
                  <h3 className="font-bold text-lg text-[#123B63]">Verify Trusted Contact</h3>
                  <p className="text-xs text-[#718096]">{otpMessage}</p>
                  {devOtpHint && (
                    <div className="bg-[#EAF4FF] p-3 rounded-xl border border-[#1769AA]/30 text-xs text-[#1769AA] font-mono font-bold">
                      {devOtpHint}
                    </div>
                  )}
                  <input
                    type="text"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-full px-4 py-3 rounded-xl border border-[#DCE7F2] text-center text-lg tracking-widest font-mono"
                  />
                  {otpError && (
                    <p className="text-xs font-semibold text-[#E53945] text-center">{otpError}</p>
                  )}
                  <div className="flex space-x-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setVerifyingContactId(null)}
                      className="flex-1 bg-gray-100 text-[#718096] py-2.5 rounded-xl text-xs font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleVerifyOtp(verifyingContactId)}
                      className="flex-1 bg-[#1769AA] text-white py-2.5 rounded-xl text-xs font-bold hover:bg-[#123B63]"
                    >
                      Confirm OTP
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Integration Status Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] space-y-4">
            <h2 className="text-xl font-bold text-[#123B63]">SMS Integration Status</h2>
            <p className="text-xs text-[#718096]">
              Configured via secure environment variables (`MSG91_AUTH_KEY`).
            </p>

            <div className="grid grid-cols-1 gap-3 pt-2">
              <div className="p-4 bg-[#F5F9FF] rounded-2xl border border-[#DCE7F2] flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-[#123B63]">MSG91 SMS Gateway</p>
                  <p className="text-[11px] text-[#718096]">Indian DLT compliant</p>
                </div>
                {configStatus?.msg91Configured ? (
                  <span className="text-xs bg-emerald-100 text-emerald-700 font-bold px-2.5 py-1 rounded-full">Active</span>
                ) : (
                  <span className="text-xs bg-amber-100 text-amber-700 font-bold px-2.5 py-1 rounded-full">Simulated</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right: User Profile & Sound Settings */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] space-y-6">
            <h2 className="text-xl font-bold text-[#123B63]">User Profile</h2>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-[#718096]">Full Name</label>
                <input
                  type="text"
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#718096]">Mobile Number</label>
                <input
                  type="tel"
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#718096]">Email Address</label>
                <input
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#718096]">Default Emergency Message</label>
                <textarea
                  rows={3}
                  value={profileForm.emergencyMessage}
                  onChange={(e) => setProfileForm({ ...profileForm, emergencyMessage: e.target.value })}
                  className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                />
              </div>

              <div className="border-t border-[#DCE7F2] pt-4 space-y-3">
                <div className="flex items-center space-x-2">
                  <Key className="w-4 h-4 text-[#1769AA]" />
                  <span className="text-sm font-bold text-[#123B63]">MSG91 SMS Gateway Credentials</span>
                </div>
                <p className="text-xs text-[#718096]">Enter your MSG91 Auth Key to send live real SMS messages to mobile phones.</p>

                <div>
                  <label className="text-xs font-semibold text-[#718096]">MSG91 Auth Key</label>
                  <input
                    type="password"
                    value={profileForm.msg91AuthKey || ''}
                    onChange={(e) => setProfileForm({ ...profileForm, msg91AuthKey: e.target.value })}
                    placeholder="Enter MSG91 Auth Key"
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#718096]">MSG91 Sender ID (e.g. SHAKTI)</label>
                  <input
                    type="text"
                    value={profileForm.msg91SenderId || ''}
                    onChange={(e) => setProfileForm({ ...profileForm, msg91SenderId: e.target.value })}
                    placeholder="SHAKTI"
                    className="w-full mt-1 px-3 py-2.5 rounded-xl border border-[#DCE7F2] text-sm bg-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleTestSms}
                  disabled={testSmsLoading}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-xl text-xs transition-colors flex items-center justify-center space-x-1.5 shadow-sm mt-2"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{testSmsLoading ? 'Sending Test SMS...' : 'Test SMS Gateway Now'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    const testMsg = `SHAKTI Test SMS: Emergency safety platform is active and ready.`;
                    window.location.href = `sms:?body=${encodeURIComponent(testMsg)}`;
                  }}
                  className="w-full bg-[#1769AA] hover:bg-[#123B63] text-white font-semibold py-2.5 rounded-xl text-xs transition-colors flex items-center justify-center space-x-1.5 shadow-sm mt-1.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Send via Phone's Native SMS App (100% Reliable)</span>
                </button>

                {testSmsStatus && (
                  <p className={`text-xs font-semibold text-center mt-1.5 ${testSmsStatus.startsWith('✓') ? 'text-emerald-600' : 'text-red-600'}`}>
                    {testSmsStatus}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center space-x-2">
                  <Bell className="w-4 h-4 text-[#1769AA]" />
                  <span className="text-sm font-semibold text-[#123B63]">Emergency Siren Sound</span>
                </div>
                <input
                  type="checkbox"
                  checked={profileForm.soundAlerts}
                  onChange={(e) => setProfileForm({ ...profileForm, soundAlerts: e.target.checked })}
                  className="w-5 h-5 accent-[#1769AA] rounded cursor-pointer"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-[#1769AA] hover:bg-[#123B63] text-white font-bold py-3 rounded-xl shadow-md transition-all text-sm mt-4"
              >
                Save Profile Settings
              </button>

              {profileSaved && (
                <p className="text-xs font-semibold text-emerald-600 text-center animate-fade-in">
                  ✓ Profile settings saved successfully!
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
