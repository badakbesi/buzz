import React, { useState, useEffect } from 'react';
import { Radio, X, LogIn } from 'lucide-react';
import { Contact, PresenceStatus, Language } from '../types';
import { PASTEL_AVATAR_PRESETS, CITY_INTEREST_TAGS } from '../mockData';
import { getPresenceDotColor } from './ChatTabs';
import { TRANSLATIONS } from '../i18n';

interface EntryScreenProps {
  isOpen: boolean;
  currentUser: Contact;
  lang: Language;
  onClose: () => void;
  onConfirmEntry: (updatedUser: {
    username: string;
    displayName: string;
    cityTag: string;
    interestTag: string;
    status: PresenceStatus;
    statusMessage: string;
    pastelBg: string;
    pastelText: string;
    pastelBorder: string;
  }) => void;
  /** Mode server (Q202c3c): handle tetap, nama tampilan, kota, dan minat diisi terpisah, warna sesuai profil. */
  modeServer?: boolean;
}

export const EntryScreen: React.FC<EntryScreenProps> = ({
  isOpen,
  currentUser,
  lang,
  onClose,
  onConfirmEntry,
  modeServer = false,
}) => {
  const t = TRANSLATIONS[lang];
  const [nickname, setNickname] = useState(currentUser.username);
  const [tagCombo, setTagCombo] = useState(`${currentUser.cityTag} • ${currentUser.interestTag}`);
  const [status, setStatus] = useState<PresenceStatus>(currentUser.status);
  const [statusMessage, setStatusMessage] = useState(currentUser.statusMessage);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [nama, setNama] = useState(currentUser.displayName);
  const [kota, setKota] = useState(currentUser.cityTag);
  const [minat, setMinat] = useState(currentUser.interestTag);

  useEffect(() => {
    if (isOpen) {
      setNickname(currentUser.username);
      setTagCombo(`${currentUser.cityTag} • ${currentUser.interestTag}`);
      setStatus(currentUser.status);
      setStatusMessage(currentUser.statusMessage);
      setNama(currentUser.displayName);
      setKota(currentUser.cityTag);
      setMinat(currentUser.interestTag);
      const idx = PASTEL_AVATAR_PRESETS.findIndex(
        (p) => p.bg.toLowerCase() === (currentUser.pastelBg || '').toLowerCase()
      );
      setSelectedPresetIdx(idx >= 0 ? idx : 0);
    }
  }, [isOpen, currentUser]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const preset = PASTEL_AVATAR_PRESETS[selectedPresetIdx] || PASTEL_AVATAR_PRESETS[0];
  const cleanNick = nickname.trim().replace(/\s+/g, '_') || 'Ratu';
  const initials = cleanNick.slice(0, 2).toUpperCase();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modeServer) {
      onConfirmEntry({
        username: currentUser.username,
        displayName: nama.trim() || currentUser.username.replace(/_/g, ' '),
        cityTag: kota.trim(),
        interestTag: minat.trim(),
        status,
        statusMessage: statusMessage.trim(),
        pastelBg: preset.bg,
        pastelText: preset.text,
        pastelBorder: preset.border,
      });
      onClose();
      return;
    }
    const parts = tagCombo.split('•').map((s) => s.trim());
    const cityTag = parts[0] || 'Nusantara';
    const interestTag = parts[1] || 'Komunitas';

    onConfirmEntry({
      username: cleanNick,
      displayName: cleanNick.replace(/_/g, ' '),
      cityTag,
      interestTag,
      status,
      statusMessage: statusMessage.trim() || 'Tersedia di jaringan Buzz',
      pastelBg: preset.bg,
      pastelText: preset.text,
      pastelBorder: preset.border,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-modal-title"
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
            <h2 id="entry-modal-title" className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
              {t.entryModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Preview Banner */}
          <div className="p-3 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-lg flex items-center gap-3">
            <div className="relative shrink-0">
              <div
                style={{
                  backgroundColor: preset.bg,
                  color: preset.text,
                  borderColor: preset.border,
                }}
                className="w-11 h-11 rounded-lg border flex items-center justify-center font-bold text-sm"
              >
                {initials}
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-slate-950 ${getPresenceDotColor(
                  status
                )}`}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                  @{cleanNick}
                </span>
                <span className="text-xs text-[#64748B] dark:text-slate-400">·</span>
                <span className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  {tagCombo}
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-slate-400 italic truncate mt-0.5">
                "{statusMessage || '...'}"
              </p>
            </div>
          </div>

          {/* Nickname Input */}
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
              {t.nicknameLabel}
            </label>
            <input
              type="text"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ratu_Id / Budi_Sby"
              maxLength={24}
              required
              readOnly={modeServer}
              title={modeServer ? (lang === 'id' ? 'Handle tidak bisa diganti' : 'Your handle cannot be changed') : undefined}
              autoFocus={!modeServer}
              className="w-full px-3 py-1.5 text-xs font-mono bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
            />
          </div>

          {modeServer ? (
            <div className="space-y-2.5">
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 -mt-2">
                {lang === 'id' ? 'Handle tidak bisa diganti; data di bawah disimpan di server Buzz.' : 'Your handle cannot be changed; the details below are saved on the Buzz server.'}
              </p>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                  {lang === 'id' ? 'Nama tampilan' : 'Display name'}
                </label>
                <input type="text" value={nama} onChange={(e) => setNama(e.target.value)} maxLength={48} autoFocus className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                    {lang === 'id' ? 'Kota' : 'City'}
                  </label>
                  <input type="text" value={kota} onChange={(e) => setKota(e.target.value)} maxLength={48} className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                    {lang === 'id' ? 'Minat' : 'Interests'}
                  </label>
                  <input type="text" value={minat} onChange={(e) => setMinat(e.target.value)} maxLength={64} className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]" />
                </div>
              </div>
            </div>
          ) : (
            <>
          {/* City / Interest Tag Selector */}
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
              {t.cityInterestTagLabel}
            </label>
            <input
              type="text"
              value={tagCombo}
              onChange={(e) => setTagCombo(e.target.value)}
              maxLength={36}
              className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7] mb-1.5"
            />
            <div className="flex flex-wrap gap-1">
              {CITY_INTEREST_TAGS.slice(0, 4).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagCombo(tag)}
                  className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                    tagCombo === tag
                      ? 'bg-[#E0F2FE] dark:bg-sky-950 border-[#0284C7] text-[#0369A1] dark:text-sky-300 font-medium'
                      : 'bg-[#F8FAFC] dark:bg-slate-950 border-[#E2E8F0] dark:border-slate-800 text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
            </>
          )}

          {/* Initial Status & Custom Message */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                {t.initialStatusLabel}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PresenceStatus)}
                className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#0284C7]"
              >
                <option value="online">{t.statusOnline}</option>
                <option value="away">{t.statusAway}</option>
                <option value="busy">{t.statusBusy}</option>
                <option value="invisible">{t.statusInvisible}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                {t.avatarColorLabel}
              </label>
              <div className="flex items-center gap-1.5 pt-1">
                {PASTEL_AVATAR_PRESETS.map((p, idx) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setSelectedPresetIdx(idx)}
                    title={p.label}
                    style={{ backgroundColor: p.bg, borderColor: p.border, color: p.text }}
                    className={`w-6 h-6 rounded border text-[10px] font-bold flex items-center justify-center cursor-pointer ${
                      selectedPresetIdx === idx ? 'ring-2 ring-[#0284C7] ring-offset-1 dark:ring-offset-slate-900' : ''
                    }`}
                  >
                    {initials[0]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
              {t.shortStatusMsgLabel}
            </label>
            <input
              type="text"
              value={statusMessage}
              onChange={(e) => setStatusMessage(e.target.value)}
              placeholder={t.editStatusPlaceholder}
              maxLength={65}
              className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E2E8F0] dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 bg-[#F8FAFC] dark:bg-slate-950 hover:bg-slate-200/60 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-slate-800 rounded-md transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t.enterNetworkBtn}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
