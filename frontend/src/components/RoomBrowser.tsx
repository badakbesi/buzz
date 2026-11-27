import React, { useState, useEffect } from 'react';
import {
  Search,
  Plus,
  Lock,
  Unlock,
  Hash,
  X,
  KeyRound,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import { PublicRoom, RoomCategory, Language } from '../types';
import { TRANSLATIONS, translateRoomCategory } from '../i18n';

interface RoomBrowserProps {
  rooms: PublicRoom[];
  activeRoomId?: string;
  compactSidebarMode?: boolean;
  lang: Language;
  onSelectRoom: (room: PublicRoom) => void;
  onCreateEphemeralRoom: (roomData: {
    name: string;
    category: RoomCategory;
    topic: string;
    motd: string;
    password?: string;
  }) => void | Promise<string | null>;
  onOpenFullCatalog?: () => void;
  onCloseFullCatalog?: () => void;
}

const CATEGORIES: ('Semua' | RoomCategory)[] = [
  'Semua',
  'Kota & Daerah',
  'Minat & Hobi',
  'Teknologi & Kode',
  'Ngobrol Santai',
];

const ROOM_CATEGORIES_ONLY: RoomCategory[] = [
  'Kota & Daerah',
  'Minat & Hobi',
  'Teknologi & Kode',
  'Ngobrol Santai',
];

export const RoomBrowser: React.FC<RoomBrowserProps> = ({
  rooms,
  activeRoomId,
  compactSidebarMode = false,
  lang,
  onSelectRoom,
  onCreateEphemeralRoom,
  onOpenFullCatalog,
  onCloseFullCatalog,
}) => {
  const t = TRANSLATIONS[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | RoomCategory>('Semua');

  // Create Ephemeral Room Modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCategory, setNewRoomCategory] = useState<RoomCategory>('Ngobrol Santai');
  const [newRoomTopic, setNewRoomTopic] = useState('');
  const [newRoomPassword, setNewRoomPassword] = useState('');
  const [createError, setCreateError] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  // Locked room password prompt state
  const [lockedRoomTarget, setLockedRoomTarget] = useState<PublicRoom | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCreateModalOpen(false);
        setLockedRoomTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const filteredRooms = rooms.filter((room) => {
    const matchesCategory =
      selectedCategory === 'Semua' || room.category === selectedCategory;
    const matchesSearch =
      room.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.topic.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const handleRoomClick = (room: PublicRoom) => {
    if (room.isLocked && room.password) {
      setLockedRoomTarget(room);
      setPasswordInput('');
      setPasswordError('');
      return;
    }
    onSelectRoom(room);
  };

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockedRoomTarget) return;
    if (
      passwordInput.trim().toLowerCase() ===
      (lockedRoomTarget.password || '').toLowerCase()
    ) {
      onSelectRoom(lockedRoomTarget);
      setLockedRoomTarget(null);
      setPasswordInput('');
      setPasswordError('');
    } else {
      setPasswordError(t.unlockPasswordError);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createBusy) return;
    setCreateError('');
    // Aturan nama ruang buzz-server: 2-32 karakter, huruf, angka, _ atau - (spasi menjadi -). Sandi kosong atau minimal 4.
    const cleanName = newRoomName.trim().replace(/^#+/, '').replace(/\s+/g, '-');
    if (!/^[A-Za-z0-9_-]{2,32}$/.test(cleanName)) {
      setCreateError(
        lang === 'id'
          ? 'Nama ruang 2-32 karakter: huruf, angka, _ atau - (spasi otomatis menjadi -).'
          : 'Room name must be 2-32 characters: letters, digits, _ or - (spaces become -).'
      );
      return;
    }
    const pw = newRoomPassword.trim();
    if (pw && pw.length < 4) {
      setCreateError(lang === 'id' ? 'Sandi ruang minimal 4 karakter, atau kosongkan.' : 'Room password needs at least 4 characters, or leave it empty.');
      return;
    }
    const topicText =
      newRoomTopic.trim() ||
      'Ruang obrolan sementara komunitas. Jaga kesopanan bersama.';
    setCreateBusy(true);
    const galat = (await onCreateEphemeralRoom({
      name: cleanName,
      category: newRoomCategory,
      topic: topicText,
      motd: `MOTD: ${topicText} (${t.ephemeralNotice})`,
      password: pw || undefined,
    })) as string | null | undefined;
    setCreateBusy(false);
    if (galat) {
      setCreateError(galat);
      return;
    }
    setNewRoomName('');
    setNewRoomTopic('');
    setNewRoomPassword('');
    setIsCreateModalOpen(false);
  };

  return (
    <div className="flex flex-col h-full min-h-0 select-none">
      {/* Header Controls */}
      <div
        className={`${
          compactSidebarMode ? 'p-2 space-y-2' : 'p-4 space-y-3'
        } bg-white dark:bg-slate-900 border-b border-[#E2E8F0] dark:border-slate-800 shrink-0`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2
              className={`${
                compactSidebarMode ? 'text-xs' : 'text-sm'
              } font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5`}
            >
              <Hash className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400" />
              <span>{t.roomDirectoryHeader}</span>
            </h2>
            {!compactSidebarMode && (
              <p className="text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                {t.roomDirectorySub}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {compactSidebarMode && onOpenFullCatalog && (
              <button
                type="button"
                onClick={onOpenFullCatalog}
                title={t.roomDirectoryHeader}
                className="p-1.5 rounded text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-[#F8FAFC] dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 cursor-pointer"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              title={t.createEphemeralRoom}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{compactSidebarMode ? t.createRoomShort : t.createEphemeralRoom}</span>
            </button>
            {!compactSidebarMode && onCloseFullCatalog && (
              <button
                type="button"
                onClick={onCloseFullCatalog}
                className="p-1.5 rounded text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Instant Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchRoomsPlaceholder}
            className="w-full pl-8 pr-6 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {CATEGORIES.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#0284C7] text-white border-[#0284C7] font-semibold'
                    : 'bg-[#F8FAFC] dark:bg-slate-950 text-[#64748B] dark:text-slate-400 border-[#E2E8F0] dark:border-slate-800 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                {translateRoomCategory(cat, lang)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Room Catalog List / Grid */}
      <div
        className={`flex-1 overflow-y-auto ${
          compactSidebarMode
            ? 'p-1.5 space-y-1 bg-white dark:bg-slate-900'
            : 'p-4 grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#F8FAFC] dark:bg-slate-950 content-start'
        }`}
      >
        {filteredRooms.map((room) => {
          const isSelected = activeRoomId === room.id;
          return (
            <div
              key={room.id}
              role="button"
              tabIndex={0}
              onClick={() => handleRoomClick(room)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleRoomClick(room);
                }
              }}
              className={`text-left rounded-lg border transition-colors cursor-pointer ${
                compactSidebarMode ? 'p-2' : 'p-3.5 shadow-2xs'
              } ${
                isSelected
                  ? 'bg-sky-50/90 dark:bg-sky-950/50 border-[#0284C7]'
                  : 'bg-white dark:bg-slate-900 border-[#E2E8F0] dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-mono text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                    {room.name}
                  </span>
                  {room.isLocked ? (
                    <span
                      title={t.lockedBadge}
                      className="inline-flex items-center gap-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-400"
                    >
                      <Lock className="w-3 h-3 shrink-0" />
                      {!compactSidebarMode && <span>{t.lockedBadge}</span>}
                    </span>
                  ) : (
                    !compactSidebarMode && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-[#10B981]">
                        <Unlock className="w-3 h-3 shrink-0" />
                        <span>{t.openBadge}</span>
                      </span>
                    )
                  )}
                  {room.isEphemeral && (
                    <span
                      title={t.ephemeralNotice}
                      className="inline-flex items-center gap-0.5 text-[10px] text-[#0284C7] dark:text-sky-400"
                    >
                      <Clock className="w-3 h-3 shrink-0" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {room.voiceParticipantIds && room.voiceParticipantIds.length > 0 && (
                    <span
                      title={t.voiceParticipantsCount.replace(
                        '{count}',
                        String(room.voiceParticipantIds.length)
                      )}
                      className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                    >
                      🔊 {room.voiceParticipantIds.length}
                    </span>
                  )}
                  <span className="font-mono text-[11px] font-semibold text-[#10B981]">
                    {room.onlineCount}/{room.maxUsers}
                  </span>
                </div>
              </div>

              <p
                className={`text-xs text-[#64748B] dark:text-slate-400 mt-1 ${
                  compactSidebarMode ? 'line-clamp-1 text-[11px]' : 'line-clamp-2'
                }`}
              >
                {room.topic}
              </p>

              <div className="flex items-center justify-between gap-2 mt-2 text-[10px] text-[#64748B] dark:text-slate-400">
                <span>
                  {translateRoomCategory(room.category, lang)} ·{' '}
                  {room.isLocked ? t.lockedBadge : t.openBadge}
                </span>
                <span className="font-mono">{room.latencyMs}ms</span>
              </div>
            </div>
          );
        })}

        {filteredRooms.length === 0 && (
          <div className="col-span-full py-8 text-center space-y-2">
            <p className="text-xs text-[#64748B] dark:text-slate-400">
              {t.noRoomsFound.replace('{query}', searchQuery)}
            </p>
            <button
              type="button"
              onClick={() => {
                setNewRoomName(searchQuery.startsWith('#') ? searchQuery : `#${searchQuery}`);
                setIsCreateModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.createNewRoomNow}</span>
            </button>
          </div>
        )}
      </div>

      {/* =====================================================================
          CREATE EPHEMERAL ROOM MODAL
      ===================================================================== */}
      {isCreateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setIsCreateModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ephemeral-room-title"
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
                <h3
                  id="ephemeral-room-title"
                  className="text-xs font-bold text-[#0F172A] dark:text-slate-100"
                >
                  {t.ephemeralModalTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1 text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-4 space-y-3.5">
              <div className="p-2.5 bg-sky-50/80 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 rounded-md flex items-center gap-2 text-xs text-[#0369A1] dark:text-sky-300">
                <Clock className="w-4 h-4 shrink-0 text-[#0284C7] dark:text-sky-400" />
                <span>{t.ephemeralNotice}</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                  {t.roomNameLabel}
                </label>
                <input
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="#Kopi-Sore-Bandung"
                  required
                  autoFocus
                  maxLength={33}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                  {t.roomCategoryLabel}
                </label>
                <select
                  value={newRoomCategory}
                  onChange={(e) => setNewRoomCategory(e.target.value as RoomCategory)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:border-[#0284C7]"
                >
                  {ROOM_CATEGORIES_ONLY.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateRoomCategory(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                  {t.roomTopicLabel}
                </label>
                <textarea
                  rows={2}
                  value={newRoomTopic}
                  onChange={(e) => setNewRoomTopic(e.target.value)}
                  placeholder={t.roomTopicPlaceholder}
                  className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-1">
                  {t.roomPasswordLabel}
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={newRoomPassword}
                    onChange={(e) => setNewRoomPassword(e.target.value)}
                    placeholder={t.roomPasswordPlaceholder}
                    className="w-full pl-8 pr-3 py-1.5 text-xs font-mono bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-snug">
                {lang === 'id'
                  ? 'Nama: 2-32 karakter (huruf, angka, _ atau -). Sandi: kosong atau minimal 4 karakter. Ruang dihapus otomatis 10 menit sesudah kosong.'
                  : 'Name: 2-32 characters (letters, digits, _ or -). Password: empty or at least 4 characters. The room is removed 10 minutes after it empties.'}
              </p>
              {createError && (
                <div role="alert" className="px-2.5 py-1.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-md">
                  {createError}
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-[#E2E8F0] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={createBusy}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 disabled:cursor-wait rounded-md cursor-pointer"
                >
                  {t.createAndJoinBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          LOCKED ROOM PASSWORD MODAL
      ===================================================================== */}
      {lockedRoomTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => setLockedRoomTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-sm bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span className="text-xs font-bold font-mono text-[#0F172A] dark:text-slate-100">
                  {t.unlockRoomTitle.replace('{room}', lockedRoomTarget.name)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLockedRoomTarget(null)}
                className="p-1 text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleUnlockSubmit} className="p-4 space-y-3">
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                {t.unlockRoomDesc}{' '}
                <code className="font-mono font-bold text-[#0F172A] dark:text-slate-100">
                  {lockedRoomTarget.password}
                </code>
                ).
              </p>

              <input
                type="text"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={t.unlockPasswordPlaceholder}
                autoFocus
                className="w-full px-3 py-1.5 text-xs font-mono bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
              />

              {passwordError && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                  {passwordError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setLockedRoomTarget(null)}
                  className="px-3 py-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-md cursor-pointer"
                >
                  {t.unlockBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
