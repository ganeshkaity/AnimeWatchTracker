"use client";

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  Download,
  KeyRound,
  Loader2,
  Lock,
  MonitorPlay,
  Save,
  Trash2,
  Trophy,
} from 'lucide-react';
import AdminGuard from '../../components/admin/AdminGuard';
import AdminShell from '../../components/admin/AdminShell';
import NotificationSettings from '../../components/NotificationSettings';
import AchievementsModal from '../../components/AchievementsModal';
import { useAuth } from '../../context/AuthContext';
import { useOffline } from '../../context/OfflineContext';
import { exportLibraryBackup } from '../../utils/exportBackup';
import { getVaultPin, resetVaultWithDataDelete, setVaultPin } from '../../utils/localStore';

function AdminSettingsContent() {
  const { currentUser, updateVlcPath, updateDefaultPlayer } = useAuth();
  const { isOffline } = useOffline();

  // Player settings
  const [customVlc, setCustomVlc] = useState(currentUser?.vlcPath || '');
  const [defaultPlayer, setDefaultPlayer] = useState(currentUser?.defaultPlayer || 'ask');
  const [savingPlayer, setSavingPlayer] = useState(false);
  const [playerNotice, setPlayerNotice] = useState('');
  const [playerError, setPlayerError] = useState('');

  // Export backup
  const [exportFormat, setExportFormat] = useState('json');
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState('');
  const [exportError, setExportError] = useState('');

  // Secret Vault PIN management
  const [currentSavedPin, setCurrentSavedPin] = useState(null);
  const [oldPinInput, setOldPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinNotice, setPinNotice] = useState('');
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);
  const [resettingVault, setResettingVault] = useState(false);

  // Achievements & Notifications
  const [showAchievements, setShowAchievements] = useState(false);
  const [showNotifications, setShowNotifications] = useState(true);

  useEffect(() => {
    setCustomVlc(currentUser?.vlcPath || '');
    setDefaultPlayer(currentUser?.defaultPlayer || 'ask');
  }, [currentUser?.vlcPath, currentUser?.defaultPlayer]);

  useEffect(() => {
    const syncPin = () => setCurrentSavedPin(getVaultPin());
    syncPin();
    window.addEventListener('vault_pin_updated', syncPin);
    return () => window.removeEventListener('vault_pin_updated', syncPin);
  }, []);

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    setSavingPlayer(true);
    setPlayerError('');
    setPlayerNotice('');
    try {
      await updateVlcPath(customVlc.trim());
      await updateDefaultPlayer(defaultPlayer);
      setPlayerNotice('Player settings saved.');
    } catch (err) {
      setPlayerError(err?.message || 'Failed to save player settings.');
    } finally {
      setSavingPlayer(false);
    }
  };

  const handleExport = async () => {
    if (!currentUser?.uid) return;
    setExporting(true);
    setExportError('');
    setExportNotice('');
    try {
      const filename = await exportLibraryBackup({ uid: currentUser.uid, format: exportFormat });
      setExportNotice(`Downloaded ${filename}`);
    } catch (err) {
      setExportError(err?.message || 'Export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleSetOrChangePin = (e) => {
    e.preventDefault();
    setPinError('');
    setPinNotice('');

    if (currentSavedPin && oldPinInput.trim() !== currentSavedPin) {
      setPinError('Current passcode is incorrect.');
      return;
    }

    if (!newPinInput || newPinInput.trim().length < 4) {
      setPinError('Passcode must be at least 4 characters.');
      return;
    }

    setVaultPin(newPinInput.trim());
    setCurrentSavedPin(newPinInput.trim());
    setOldPinInput('');
    setNewPinInput('');
    setPinNotice(currentSavedPin ? 'Vault passcode updated.' : 'Vault passcode created.');
  };

  const handleConfirmVaultReset = async () => {
    setResettingVault(true);
    setPinError('');
    setPinNotice('');
    try {
      await resetVaultWithDataDelete();
      setCurrentSavedPin(null);
      setOldPinInput('');
      setNewPinInput('');
      setShowForgotConfirm(false);
      setPinNotice('Vault data deleted and passcode cleared.');
    } catch (err) {
      setPinError(err?.message || 'Failed to reset vault.');
    } finally {
      setResettingVault(false);
    }
  };

  return (
    <AdminShell
      title="Settings"
      subtitle="Playback defaults, library backups, Secret Vault passcode, achievements, and notifications."
    >
      <div className="max-w-4xl space-y-6">
        {/* 1. Player Settings */}
        <section className="border border-white/10 bg-[#0b1120]">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center gap-2">
            <MonitorPlay size={15} className="text-[#7c5cff]" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
              Media Player Defaults
            </h2>
          </div>

          <form onSubmit={handleSavePlayer} className="p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Custom VLC Path
                </label>
                <input
                  type="text"
                  placeholder="C:\Program Files\VideoLAN\VLC\vlc.exe"
                  value={customVlc}
                  onChange={(e) => setCustomVlc(e.target.value)}
                  className="w-full h-9 px-3 rounded-[4px] bg-[#080d18] border border-white/15 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-[#7c5cff]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Default Media Player
                </label>
                <select
                  value={defaultPlayer}
                  onChange={(e) => setDefaultPlayer(e.target.value)}
                  className="w-full h-9 px-3 rounded-[4px] bg-[#080d18] border border-white/15 text-xs text-white focus:outline-none focus:border-[#7c5cff]"
                >
                  <option value="ask">Ask every time</option>
                  <option value="mediaserver">Media Server Player</option>
                  <option value="vlc">VLC Player (Local Desktop)</option>
                </select>
              </div>
            </div>

            {playerError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle size={13} /> {playerError}
              </p>
            )}
            {playerNotice && (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <Check size={13} /> {playerNotice}
              </p>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={savingPlayer || isOffline}
                className="h-9 px-4 rounded-[4px] bg-[#7c5cff] hover:bg-[#6b4bf5] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
              >
                {savingPlayer ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                <span>{savingPlayer ? 'Saving...' : 'Save Player Settings'}</span>
              </button>
            </div>
          </form>
        </section>

        {/* 2. Export Data */}
        <section className="border border-white/10 bg-[#0b1120]">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center gap-2">
            <Download size={15} className="text-slate-300" />
            <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
              Export Data Backup
            </h2>
          </div>

          <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-white">Full Firestore Library Backup</p>
              <p className="text-xs text-slate-400 leading-relaxed max-w-xl">
                Exports Anime, Movies, Web Series, Watchlist, Manga, Audio Stories, Notes, Schedule, Movie Groups, and Settings.
              </p>
              {exportError && (
                <p className="text-xs text-rose-400 pt-1">{exportError}</p>
              )}
              {exportNotice && (
                <p className="text-xs text-emerald-400 pt-1 flex items-center gap-1.5">
                  <Check size={13} /> {exportNotice}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="flex border border-white/15 rounded-[4px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExportFormat('csv')}
                  className={`h-9 px-3 text-xs font-medium cursor-pointer transition-colors ${
                    exportFormat === 'csv'
                      ? 'bg-[#7c5cff] text-white'
                      : 'bg-[#080d18] text-slate-400 hover:text-white'
                  }`}
                >
                  CSV
                </button>
                <button
                  type="button"
                  onClick={() => setExportFormat('json')}
                  className={`h-9 px-3 text-xs font-medium cursor-pointer transition-colors border-l border-white/15 ${
                    exportFormat === 'json'
                      ? 'bg-[#7c5cff] text-white'
                      : 'bg-[#080d18] text-slate-400 hover:text-white'
                  }`}
                >
                  JSON
                </button>
              </div>

              <button
                type="button"
                onClick={handleExport}
                disabled={exporting || isOffline}
                className="h-9 px-4 rounded-[4px] border border-white/20 hover:border-white/35 bg-[#080d18] hover:bg-white/[0.04] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45"
              >
                {exporting ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                <span>{exporting ? 'Exporting...' : `Download .${exportFormat}`}</span>
              </button>
            </div>
          </div>
        </section>

        {/* 3. Secret Vault Passcode */}
        <section className="border border-white/10 bg-[#0b1120]">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock size={15} className="text-slate-300" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
                Secret Vault Passcode
              </h2>
            </div>
            <span className={`text-[11px] font-medium ${currentSavedPin ? 'text-emerald-400' : 'text-slate-500'}`}>
              {currentSavedPin ? 'PIN Active' : 'No PIN Set'}
            </span>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">
              Manage the passcode used to unlock your hidden shelf from the Home page search bar.
            </p>

            {pinNotice && (
              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                <Check size={13} /> {pinNotice}
              </p>
            )}
            {pinError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle size={13} /> {pinError}
              </p>
            )}

            {showForgotConfirm ? (
              <div className="p-4 border border-rose-500/40 bg-rose-950/20 space-y-3">
                <p className="text-xs font-semibold text-rose-200">
                  Delete all Secret Vault items and clear passcode?
                </p>
                <p className="text-xs text-rose-300/80 leading-relaxed">
                  This permanently deletes all hidden items inside your Secret Vault across devices and removes your current passcode.
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotConfirm(false)}
                    disabled={resettingVault}
                    className="h-8 px-3 rounded-[4px] border border-white/15 text-xs text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmVaultReset}
                    disabled={resettingVault}
                    className="h-8 px-3.5 rounded-[4px] bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 size={12} />
                    <span>{resettingVault ? 'Deleting...' : 'Delete All & Reset'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSetOrChangePin} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentSavedPin && (
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Current Passcode
                      </label>
                      <input
                        type="password"
                        value={oldPinInput}
                        onChange={(e) => setOldPinInput(e.target.value)}
                        placeholder="Enter current PIN"
                        className="w-full h-9 px-3 rounded-[4px] bg-[#080d18] border border-white/15 text-xs text-white font-mono tracking-widest focus:outline-none focus:border-[#7c5cff]"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      {currentSavedPin ? 'New Passcode' : 'Create Passcode'}
                    </label>
                    <input
                      type="password"
                      value={newPinInput}
                      onChange={(e) => setNewPinInput(e.target.value)}
                      placeholder="Minimum 4 characters"
                      className="w-full h-9 px-3 rounded-[4px] bg-[#080d18] border border-white/15 text-xs text-white font-mono tracking-widest focus:outline-none focus:border-[#7c5cff]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {currentSavedPin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgotConfirm(true);
                        setPinError('');
                      }}
                      className="text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
                    >
                      Forgot passcode? Reset &amp; wipe vault
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">Create a passcode to enable Secret Vault.</span>
                  )}

                  <button
                    type="submit"
                    className="h-9 px-4 rounded-[4px] border border-white/20 hover:border-[#7c5cff]/60 bg-[#080d18] hover:bg-white/[0.04] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <KeyRound size={13} />
                    <span>{currentSavedPin ? 'Update Passcode' : 'Set Passcode'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* 4. Achievements & Badges */}
        <section className="border border-white/10 bg-[#0b1120] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Trophy size={18} className="text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h2 className="text-sm font-medium text-white">Achievements &amp; Badges</h2>
              <p className="text-xs text-slate-400">
                Inspect milestones, watch hours, and unlocked collector ranks.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAchievements(true)}
            className="h-9 px-4 rounded-[4px] border border-white/20 hover:border-white/35 bg-[#080d18] hover:bg-white/[0.04] text-xs font-semibold text-white transition-colors cursor-pointer shrink-0"
          >
            View Badges
          </button>
        </section>

        {/* 5. Notifications Hub */}
        <section className="border border-white/10 bg-[#0b1120]">
          <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bell size={15} className="text-slate-300" />
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-300">
                Notifications Hub
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowNotifications((prev) => !prev)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              {showNotifications ? 'Collapse' : 'Expand'}
            </button>
          </div>

          {showNotifications && (
            <div className="p-5">
              <NotificationSettings isCompact={true} />
            </div>
          )}
        </section>
      </div>

      <AchievementsModal isOpen={showAchievements} onClose={() => setShowAchievements(false)} />
    </AdminShell>
  );
}

export default function AdminSettingsPage() {
  return (
    <AdminGuard>
      <AdminSettingsContent />
    </AdminGuard>
  );
}
