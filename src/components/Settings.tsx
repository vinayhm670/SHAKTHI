import React, { useState, useEffect } from 'react';
import { CheckCircle, Trash2, Plus, Bell, MessageSquare, Edit2, AlertCircle, Copy, LogOut } from 'lucide-react';
import { Contact, UserProfile } from '../types';
import { playClickSound } from '../utils/audio';
import {
  MESSAGING_APP_INSTRUCTION,
  normalizeIndianPhone,
  buildWelcomeMessage,
  buildWelcomeSmsHref
} from '../utils/sms';
import { apiFetch } from '../utils/api';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsProps {
  userProfile: UserProfile;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile>>;
  contacts: Contact[];
  onRefreshContacts: () => void;
  onNavigateTab?: (tab: 'home' | 'safewalk' | 'smartwatch' | 'settings') => void;
  onLogout?: () => void;
}

export const Settings: React.FC<SettingsProps> = ({
  userProfile,
  setUserProfile,
  contacts,
  onRefreshContacts,
  onNavigateTab,
  onLogout
}) => {
  const [profileForm, setProfileForm] = useState(userProfile);
  const [profileSaved, setProfileSaved] = useState(false);

  // New Contact form state
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [newContactRelationship, setNewContactRelationship] = useState('Family');
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactError, setContactError] = useState('');

  // Edit Contact state
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRelationship, setEditRelationship] = useState('Family');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingWelcome, setPendingWelcome] = useState<{
    name: string;
    phone: string;
    message: string;
    href: string;
  } | null>(null);
  const [welcomeCopied, setWelcomeCopied] = useState(false);

  useEffect(() => {
    setProfileForm(userProfile);
  }, [userProfile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    playClickSound();
    try {
      const res = await apiFetch('/api/profile', {
        method: 'PUT',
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
    setContactError('');
    const normalized = normalizeIndianPhone(newContactPhone);
    if (!normalized) {
      setContactError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    const userOwnNormalized = normalizeIndianPhone(userProfile.phone);
    if (userOwnNormalized && normalized === userOwnNormalized) {
      setContactError('You cannot add your own mobile number as a trusted contact.');
      return;
    }
    if (contacts.some((c) => normalizeIndianPhone(c.phone) === normalized)) {
      setContactError('This mobile number is already added as a trusted contact.');
      return;
    }

    playClickSound();
    try {
      const res = await apiFetch('/api/contacts', {
        method: 'POST',
        body: JSON.stringify({
          name: newContactName,
          phone: normalized,
          relationship: newContactRelationship,
          verified: true
        })
      });
      if (res.ok) {
        const savedName = newContactName.trim();
        const welcomeMessage = buildWelcomeMessage(savedName);
        const welcomeHref = buildWelcomeSmsHref(normalized, savedName);
        setPendingWelcome({
          name: savedName,
          phone: normalized,
          message: welcomeMessage,
          href: welcomeHref
        });
        setNewContactName('');
        setNewContactPhone('');
        setShowAddContact(false);
        onRefreshContacts();
        window.location.href = welcomeHref;
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleStartEdit = (contact: Contact) => {
    playClickSound();
    setEditingContactId(contact.id);
    setEditName(contact.name);
    setEditPhone(contact.phone);
    setEditRelationship(contact.relationship);
    setContactError('');
  };

  const handleUpdateContact = async (e: React.FormEvent, id: string) => {
    e.preventDefault();
    setContactError('');
    const normalized = normalizeIndianPhone(editPhone);
    if (!normalized) {
      setContactError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    const userOwnNormalized = normalizeIndianPhone(userProfile.phone);
    if (userOwnNormalized && normalized === userOwnNormalized) {
      setContactError('You cannot add your own mobile number as a trusted contact.');
      return;
    }
    if (contacts.some((c) => c.id !== id && normalizeIndianPhone(c.phone) === normalized)) {
      setContactError('This mobile number is already used by another contact.');
      return;
    }

    playClickSound();
    try {
      const res = await apiFetch(`/api/contacts/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName,
          phone: normalized,
          relationship: editRelationship,
          verified: true
        })
      });
      if (res.ok) {
        setEditingContactId(null);
        onRefreshContacts();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteContact = async (id: string) => {
    playClickSound();
    try {
      await apiFetch(`/api/contacts/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onRefreshContacts();
    } catch (e) {
      console.error(e);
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
            Manage your profile, trusted contacts, and emergency messaging configuration.
          </p>
        </div>
      </div>

      <PWAInstallButton variant="card" />

      {contacts.length === 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 p-4 sm:p-5 rounded-2xl flex items-start space-x-3 text-amber-900 shadow-sm">
          <AlertCircle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="font-bold text-sm">No Trusted Contacts Added</h3>
            <p className="text-xs text-amber-800">
              You must add at least one trusted contact to address your emergency SOS SMS messages correctly.
            </p>
            <button
              type="button"
              onClick={() => {
                playClickSound();
                setShowAddContact(true);
              }}
              className="mt-2 inline-flex items-center space-x-1.5 bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Contact Now</span>
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Trusted Contacts Management */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] space-y-6">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold text-[#123B63]">Trusted Contacts</h2>
                <p className="text-xs text-[#718096]">Add, edit, and manage emergency contacts for SOS SMS.</p>
              </div>
              <button
                onClick={() => { playClickSound(); setShowAddContact(!showAddContact); }}
                className="bg-[#1769AA] hover:bg-[#123B63] text-white px-4 py-2 rounded-xl text-sm font-semibold flex items-center space-x-1.5 shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Contact</span>
              </button>
            </div>

            {contactError && (
              <p className="text-xs font-bold text-[#E53945] bg-red-50 p-3 rounded-xl border border-red-200">
                {contactError}
              </p>
            )}

            {/* Welcome SMS Ready Banner after adding a trusted contact */}
            {pendingWelcome && (
              <div className="bg-emerald-50 border-2 border-emerald-300 p-4 rounded-2xl space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-emerald-800">
                      Trusted Contact Added — Message Ready to Send
                    </p>
                    <p className="text-xs text-emerald-900 mt-0.5">
                      To: <b>{pendingWelcome.name}</b> ({pendingWelcome.phone}) • {MESSAGING_APP_INSTRUCTION}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingWelcome(null)}
                    className="text-xs font-bold text-emerald-800 hover:underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
                <div className="bg-white border border-emerald-200 rounded-xl p-3 text-xs text-[#123B63] font-medium">
                  {pendingWelcome.message}
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={pendingWelcome.href}
                    onClick={() => playClickSound()}
                    className="inline-flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Send Welcome SMS</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(pendingWelcome.message);
                      setWelcomeCopied(true);
                      setTimeout(() => setWelcomeCopied(false), 2000);
                    }}
                    className="inline-flex items-center space-x-1.5 bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3.5 py-2 rounded-xl text-xs font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{welcomeCopied ? 'Copied!' : 'Copy Message'}</span>
                  </button>
                </div>
              </div>
            )}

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
                    <label className="text-xs font-semibold text-[#718096]">Mobile Number (10 digits)</label>
                    <input
                      type="tel"
                      required
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      placeholder="9876543210"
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
                    Save Contact (+91)
                  </button>
                </div>
              </form>
            )}

            {/* Contacts List */}
            <div className="space-y-3">
              {contacts.length === 0 ? (
                <div className="p-6 text-center bg-[#F5F9FF] rounded-2xl border border-dashed border-[#DCE7F2]">
                  <p className="text-sm font-bold text-[#123B63]">No contacts saved yet.</p>
                  <p className="text-xs text-[#718096] mt-1">Add trusted contacts to include them in SOS SMS alerts.</p>
                </div>
              ) : (
                contacts.map((contact) => (
                  <div key={contact.id} className="p-4 bg-[#F5F9FF] rounded-2xl border border-[#DCE7F2]">
                    {editingContactId === contact.id ? (
                      /* Inline Edit Form */
                      <form onSubmit={(e) => handleUpdateContact(e, contact.id)} className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-[#DCE7F2] text-xs bg-white"
                            placeholder="Name"
                          />
                          <input
                            type="tel"
                            required
                            value={editPhone}
                            onChange={(e) => setEditPhone(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-[#DCE7F2] text-xs bg-white"
                            placeholder="10-digit mobile"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={editRelationship}
                            onChange={(e) => setEditRelationship(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-[#DCE7F2] text-xs bg-white"
                          >
                            <option value="Father">Father</option>
                            <option value="Mother">Mother</option>
                            <option value="Sister">Sister</option>
                            <option value="Brother">Brother</option>
                            <option value="Spouse">Spouse / Partner</option>
                            <option value="Friend">Friend</option>
                            <option value="Colleague">Colleague</option>
                          </select>
                          <div className="flex space-x-2">
                            <button
                              type="button"
                              onClick={() => setEditingContactId(null)}
                              className="px-3 py-1.5 bg-gray-200 text-[#123B63] rounded-xl text-xs font-semibold"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              className="px-3 py-1.5 bg-[#1769AA] text-white rounded-xl text-xs font-bold"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      /* Display Row */
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-[#123B63]">{contact.name}</span>
                            <span className="text-xs bg-[#EAF4FF] text-[#1769AA] px-2 py-0.5 rounded-full font-semibold">
                              {contact.relationship}
                            </span>
                          </div>
                          <p className="text-xs text-[#718096] mt-0.5">{contact.phone}</p>
                        </div>

                        <div className="flex items-center space-x-2 w-full sm:w-auto justify-end flex-wrap gap-2">
                          <a
                            href={buildWelcomeSmsHref(contact.phone, contact.name)}
                            onClick={() => playClickSound()}
                            className="inline-flex items-center space-x-1 text-xs font-bold text-[#1769AA] bg-blue-50 hover:bg-blue-100 px-2.5 py-2 rounded-xl transition-colors"
                            title="Send welcome SMS again to this contact"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Send SMS again</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleStartEdit(contact)}
                            className="p-2 text-[#718096] hover:text-[#1769AA] hover:bg-blue-50 rounded-xl transition-colors"
                            aria-label={`Edit ${contact.name}`}
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>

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
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Emergency SMS Setup Card */}
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] space-y-4">
            <h2 className="text-xl font-bold text-[#123B63]">Emergency SMS Setup</h2>
            <p className="text-xs text-[#718096]">
              When you tap SOS, SHAKTI prepares an emergency SMS addressed to all saved contacts. {MESSAGING_APP_INSTRUCTION}.
            </p>

            <div className="p-4 bg-[#F5F9FF] rounded-2xl border border-[#DCE7F2] flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#123B63]">Phone Messaging App</p>
                <p className="text-[11px] text-[#718096]">
                  {contacts.length > 0 ? `${contacts.length} contact(s) queued` : 'No contacts queued'}
                </p>
              </div>
              <span className="text-xs bg-emerald-100 text-emerald-700 font-bold px-2.5 py-1 rounded-full shrink-0">
                Ready
              </span>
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

            {onLogout && (
              <div className="pt-4 border-t border-[#DCE7F2] space-y-2">
                <p className="text-xs text-[#718096]">
                  Signed in on this device as <b className="text-[#123B63]">{userProfile.name}</b> ({userProfile.phone}).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onLogout();
                  }}
                  className="w-full inline-flex items-center justify-center space-x-2 bg-red-50 hover:bg-red-100 text-[#E53945] border border-red-200 font-bold py-3 rounded-xl transition-colors text-sm"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log Out / Switch User</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
