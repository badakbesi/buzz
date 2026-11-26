import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  Search,
  X,
  Paperclip,
  BellRing,
  Terminal,
  MapPin,
  Wifi,
  UserPlus,
  Ban,
  Clock,
  FolderCog,
  StickyNote,
  Check,
  VolumeX,
  Volume2,
  Mic,
  Phone,
  Video,
  PhoneIncoming,
} from 'lucide-react';
import {
  Contact,
  PublicRoom,
  P2PTransfer,
  ContactGroup,
  Language,
  ActiveCallSession,
} from '../types';
import { CONTACT_GROUPS } from '../mockData';
import { getPresenceDotColor, getPresenceLabel } from './ChatTabs';
import { P2PTransferCard } from './P2PTransferCard';
import { TRANSLATIONS, translateGroup } from '../i18n';

interface RoomRosterProps {
  mode: 'room' | 'private';
  currentUser: Contact;
  activeRoom?: PublicRoom;
  activeContact?: Contact;
  contacts: Contact[];
  p2pTransfers: P2PTransfer[];
  activeCall: ActiveCallSession | null;
  isOpenOnMobileOrTablet: boolean;
  lang: Language;
  onCloseDrawer: () => void;
  onUserClick: (contact: Contact, e: React.MouseEvent) => void;
  onTriggerColek: () => void;
  onTriggerP2PFile: () => void;
  onCancelP2P: (transferId: string) => void;
  onSimulateRoomJoinLeave: () => void;
  onUpdateContactGroupAndNote: (
    contactId: string,
    group: ContactGroup,
    note: string
  ) => void;
  onToggleIgnoreSession: (contactId: string) => void;
  onToggleBlockPermanent: (contactId: string) => void;
  onStartPrivateCall?: (contact: Contact, withVideo: boolean) => void;
  onSimulateIncomingCall?: (contact: Contact) => void;
}

export const RoomRoster: React.FC<RoomRosterProps> = ({
  mode,
  currentUser,
  activeRoom,
  activeContact,
  contacts,
  p2pTransfers,
  activeCall,
  isOpenOnMobileOrTablet,
  lang,
  onCloseDrawer,
  onUserClick,
  onTriggerColek,
  onTriggerP2PFile,
  onCancelP2P,
  onSimulateRoomJoinLeave,
  onUpdateContactGroupAndNote,
  onToggleIgnoreSession,
  onToggleBlockPermanent,
  onStartPrivateCall,
  onSimulateIncomingCall,
}) => {
  const t = TRANSLATIONS[lang];
  const [filterText, setFilterText] = useState('');
  const [draftNote, setDraftNote] = useState(activeContact?.personalNote || '');
  const [isEditingNote, setIsEditingNote] = useState(false);

  useEffect(() => {
    setDraftNote(activeContact?.personalNote || '');
    setIsEditingNote(false);
  }, [activeContact?.id, activeContact?.personalNote]);

  const voiceIdsInRoom = React.useMemo(() => {
    if (!activeRoom) return [];
    if (activeCall && activeCall.mode === 'group' && activeCall.targetId === activeRoom.id) {
      return activeCall.participantIds;
    }
    return activeRoom.voiceParticipantIds || [];
  }, [activeRoom, activeCall]);

  const speakingIdsInRoom = React.useMemo(() => {
    if (!activeRoom) return [];
    if (activeCall && activeCall.mode === 'group' && activeCall.targetId === activeRoom.id) {
      return activeCall.speakingIds;
    }
    // Default subtle active speaker highlight on the first voice participant in room
    return voiceIdsInRoom.length > 0 ? [voiceIdsInRoom[0]] : [];
  }, [activeRoom, activeCall, voiceIdsInRoom]);

  const roomMembers = React.useMemo(() => {
    if (!activeRoom) return [];
    const allContacts = [currentUser, ...contacts.filter((c) => !c.isBlocked)];
    return activeRoom.memberIds
      .map((id) => {
        const found = allContacts.find((c) => c.id === id);
        if (!found) return null;
        const isMod = found.roomRoles?.[activeRoom.id] === 'mod';
        const isInVoice = voiceIdsInRoom.includes(found.id);
        const isSpeaking = speakingIdsInRoom.includes(found.id) && !found.isIgnored;
        const isIdle = (found.idleMinutes || 0) > 10 || found.status === 'away';
        return { contact: found, isMod, isInVoice, isSpeaking, isIdle };
      })
      .filter(
        (
          item
        ): item is {
          contact: Contact;
          isMod: boolean;
          isInVoice: boolean;
          isSpeaking: boolean;
          isIdle: boolean;
        } => item !== null
      )
      .filter(
        (item) =>
          item.contact.username.toLowerCase().includes(filterText.toLowerCase()) ||
          item.contact.displayName.toLowerCase().includes(filterText.toLowerCase())
      );
  }, [activeRoom, contacts, currentUser, filterText, voiceIdsInRoom, speakingIdsInRoom]);

  // 4 Distinct Roster Categories: Penjaga Ruang (Mod), Sedang Bicara / di Voice, Anggota Aktif, Idle (>10m)
  const modMembers = roomMembers.filter((m) => m.isMod);
  const voiceMembers = roomMembers.filter((m) => m.isInVoice);
  const activeMembers = roomMembers.filter((m) => !m.isMod && !m.isIdle);
  const idleMembers = roomMembers.filter((m) => !m.isMod && m.isIdle);

  const contactTransfers = React.useMemo(() => {
    if (!activeContact) return p2pTransfers;
    const specific = p2pTransfers.filter((t) => t.peerId === activeContact.id);
    return specific.length > 0 ? specific : p2pTransfers;
  }, [activeContact, p2pTransfers]);

  const panelContent = (
    <div className="w-[250px] bg-white dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1F2937] flex flex-col h-full select-none shrink-0">
      {mode === 'room' && activeRoom ? (
        <>
          {/* Header */}
          <div className="p-3 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {t.roomOccupantsHeader}
                </h3>
              </div>
              <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                {roomMembers.length} · {activeRoom.name} ({activeRoom.onlineCount}/
                {activeRoom.maxUsers})
              </p>
            </div>

            <button
              type="button"
              onClick={onCloseDrawer}
              title={t.close}
              aria-label={t.close}
              className="lg:hidden p-1 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search & Simulate Join/Leave */}
          <div className="p-2 border-b border-[#E2E8F0] dark:border-[#1F2937] space-y-1.5 bg-white dark:bg-[#111827]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder={t.searchOccupantsPlaceholder}
                className="w-full pl-8 pr-6 py-1 text-xs bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#111827] focus:border-[#0284C7]"
              />
              {filterText && (
                <button
                  type="button"
                  onClick={() => setFilterText('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onSimulateRoomJoinLeave}
              title={t.simulateJoinLeaveBtn}
              className="w-full flex items-center justify-center gap-1.5 px-2 py-1 text-[11px] font-medium text-[#0F172A] dark:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3 h-3 text-[#0284C7] shrink-0" />
              <span>{t.simulateJoinLeaveBtn}</span>
            </button>
          </div>

          {/* Roster Groups */}
          <div className="flex-1 overflow-y-auto p-2 space-y-3">
            {/* Group 1: Sedang Bicara / di Voice */}
            {voiceMembers.length > 0 && (
              <div className="p-1.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/50">
                <div className="px-1 pb-1 flex items-center justify-between text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  <span className="flex items-center gap-1">
                    <Volume2 className="w-3 h-3 text-[#10B981]" />
                    <span>{t.voiceRosterGroup}</span>
                  </span>
                  <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200">
                    {voiceMembers.length}
                  </span>
                </div>
                <div className="space-y-0.5">
                  {voiceMembers.map(({ contact, isSpeaking }) => (
                    <button
                      key={`voice-${contact.id}`}
                      type="button"
                      onClick={(e) => onUserClick(contact, e)}
                      className="w-full flex items-center gap-2 px-1.5 py-1 rounded hover:bg-white/80 dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer group"
                    >
                      <div className="relative shrink-0">
                        <div
                          style={{
                            backgroundColor: contact.pastelBg,
                            color: contact.pastelText,
                            borderColor: contact.pastelBorder,
                          }}
                          className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold text-[10px] transition-all ${
                            isSpeaking
                              ? 'ring-2 ring-[#10B981] scale-105'
                              : ''
                          }`}
                        >
                          {contact.avatarInitials}
                        </div>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-semibold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate group-hover:underline">
                            @{contact.username}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#10B981] font-mono truncate">
                          {isSpeaking ? `🎙️ ${t.speakingNowBadge}` : 'Opus 64kbps'}
                        </p>
                      </div>

                      <Mic
                        className={`w-3 h-3 shrink-0 ${
                          isSpeaking
                            ? 'text-[#10B981] animate-pulse'
                            : 'text-slate-400'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Group 2: Penjaga Ruang (Mod) */}
            {modMembers.length > 0 && (
              <div>
                <div className="px-1.5 pb-1 flex items-center justify-between text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                  <span className="flex items-center gap-1">
                    <Shield className="w-3 h-3 text-[#0284C7]" />
                    <span>{t.roomModsGroup}</span>
                  </span>
                  <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">
                    {modMembers.length}
                  </span>
                </div>
                <div className="space-y-0.5">
                  {modMembers.map(({ contact, isSpeaking }) => (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={(e) => onUserClick(contact, e)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer group"
                    >
                      <div className="relative shrink-0">
                        <div
                          style={{
                            backgroundColor: contact.pastelBg,
                            color: contact.pastelText,
                            borderColor: contact.pastelBorder,
                          }}
                          className={`w-6 h-6 rounded border flex items-center justify-center font-bold text-[10px] ${
                            isSpeaking ? 'ring-2 ring-[#10B981]' : ''
                          }`}
                        >
                          {contact.avatarInitials}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                            contact.status
                          )}`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-semibold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate group-hover:underline">
                            @{contact.username}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          {contact.cityTag} · {contact.statusMessage}
                        </p>
                      </div>

                      <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                        {contact.pingMs}ms
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Group 3: Anggota Aktif */}
            <div>
              <div className="px-1.5 pb-1 flex items-center justify-between text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                <span>{t.activeMembersGroup}</span>
                <span className="font-mono text-[#64748B] dark:text-[#94A3B8]">
                  {activeMembers.length}
                </span>
              </div>
              <div className="space-y-0.5">
                {activeMembers.map(({ contact, isSpeaking }) => (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={(e) => onUserClick(contact, e)}
                    className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer group"
                  >
                    <div className="relative shrink-0">
                      <div
                        style={{
                          backgroundColor: contact.pastelBg,
                          color: contact.pastelText,
                          borderColor: contact.pastelBorder,
                        }}
                        className={`w-6 h-6 rounded border flex items-center justify-center font-bold text-[10px] ${
                          isSpeaking ? 'ring-2 ring-[#10B981]' : ''
                        }`}
                      >
                        {contact.avatarInitials}
                      </div>
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                          contact.status
                        )}`}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-medium font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate group-hover:underline">
                          {contact.username}
                          {contact.id === 'me' && (
                            <span className="ml-1 text-[10px] font-sans text-[#64748B] dark:text-[#94A3B8]">
                              {t.youBadge}
                            </span>
                          )}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                        {contact.statusMessage}
                      </p>
                    </div>

                    <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                      {contact.pingMs}ms
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Group 4: Idle (>10m) with dimmed text */}
            {idleMembers.length > 0 && (
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="px-1.5 pb-1 flex items-center justify-between text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>{t.idleMembersGroup}</span>
                  </span>
                  <span className="font-mono">{idleMembers.length}</span>
                </div>
                <div className="space-y-0.5">
                  {idleMembers.map(({ contact }) => (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={(e) => onUserClick(contact, e)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800/70 text-left transition-colors cursor-pointer opacity-60 hover:opacity-95 group"
                    >
                      <div className="relative shrink-0">
                        <div
                          style={{
                            backgroundColor: contact.pastelBg,
                            color: contact.pastelText,
                            borderColor: contact.pastelBorder,
                          }}
                          className="w-6 h-6 rounded border flex items-center justify-center font-bold text-[10px]"
                        >
                          {contact.avatarInitials}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-1 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                            contact.status
                          )}`}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <span className="block text-xs font-mono text-[#64748B] dark:text-[#94A3B8] truncate group-hover:underline">
                          {contact.username}
                        </span>
                        <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                          Idle {contact.idleMinutes || 15}m · {contact.statusMessage}
                        </p>
                      </div>

                      <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                        {contact.idleMinutes || 15}m
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0B0F19] border-t border-[#E2E8F0] dark:border-[#1F2937] text-[11px] text-[#64748B] dark:text-[#94A3B8]">
            {t.rosterFooterHint}
          </div>
        </>
      ) : mode === 'private' && activeContact ? (
        <>
          {/* Private Chat: Info Kontak, Panggilan Cepat, Grup Kontak, & Log Transfer P2P */}
          <div className="p-3 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.contactInfoHeader}
              </h3>
              <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                @{activeContact.username}
              </p>
            </div>
            <button
              type="button"
              onClick={onCloseDrawer}
              title={t.close}
              aria-label={t.close}
              className="lg:hidden p-1 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
            {/* Contact Profile Card */}
            <div className="space-y-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="relative shrink-0">
                  <div
                    style={{
                      backgroundColor: activeContact.pastelBg,
                      color: activeContact.pastelText,
                      borderColor: activeContact.pastelBorder,
                    }}
                    className="w-11 h-11 rounded-md border flex items-center justify-center font-bold text-sm"
                  >
                    {activeContact.avatarInitials}
                  </div>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                      activeContact.status
                    )}`}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {activeContact.displayName}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                    {getPresenceLabel(activeContact.status, lang)}
                  </p>
                </div>
              </div>

              {/* Quick Voice & Video Call Actions in Right Panel */}
              {onStartPrivateCall && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onStartPrivateCall(activeContact, false)}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-xs font-semibold text-white bg-[#10B981] hover:bg-emerald-600 transition-colors cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.voiceCallBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPrivateCall(activeContact, true)}
                      className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.videoCallBtn}</span>
                    </button>
                  </div>

                  {onSimulateIncomingCall && (
                    <button
                      type="button"
                      onClick={() => onSimulateIncomingCall(activeContact)}
                      className="w-full flex items-center justify-center gap-1.5 py-1 px-2 rounded text-[11px] font-medium text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/50 border border-sky-200 dark:border-sky-800 transition-colors cursor-pointer"
                    >
                      <PhoneIncoming className="w-3 h-3 shrink-0" />
                      <span>{t.simulateIncomingCallBtn}</span>
                    </button>
                  )}
                </div>
              )}

              <p className="text-xs text-[#0F172A] dark:text-slate-200 italic bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded p-2">
                "{activeContact.statusMessage}"
              </p>

              {/* Grup Kontak & Catatan Pribadi Section */}
              <div className="p-2.5 bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md space-y-2">
                <div>
                  <label className="flex items-center gap-1 text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] mb-1">
                    <FolderCog className="w-3 h-3 text-[#0284C7]" />
                    <span>{t.contactGroupLabel}</span>
                  </label>
                  <select
                    value={activeContact.group}
                    onChange={(e) =>
                      onUpdateContactGroupAndNote(
                        activeContact.id,
                        e.target.value as ContactGroup,
                        activeContact.personalNote || ''
                      )
                    }
                    className="w-full px-2 py-1 text-xs bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#0284C7]"
                  >
                    {CONTACT_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {translateGroup(g, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="flex items-center justify-between text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8] mb-1">
                    <span className="flex items-center gap-1">
                      <StickyNote className="w-3 h-3 text-[#0284C7]" />
                      <span>{t.personalNoteLabel}</span>
                    </span>
                  </label>
                  {isEditingNote ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            onUpdateContactGroupAndNote(
                              activeContact.id,
                              activeContact.group,
                              draftNote.trim()
                            );
                            setIsEditingNote(false);
                          }
                        }}
                        placeholder={t.shortNotePlaceholder}
                        autoFocus
                        className="flex-1 min-w-0 px-2 py-1 text-xs bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border border-[#0284C7] rounded"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateContactGroupAndNote(
                            activeContact.id,
                            activeContact.group,
                            draftNote.trim()
                          );
                          setIsEditingNote(false);
                        }}
                        className="p-1 bg-[#0284C7] text-white rounded cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsEditingNote(true)}
                      className="w-full text-left px-2 py-1 text-xs bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded text-[#0F172A] dark:text-[#F8FAFC] hover:border-slate-300 dark:hover:border-slate-600 truncate cursor-pointer"
                    >
                      {activeContact.personalNote || t.addShortNoteBtn}
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {activeContact.cityTag} · {activeContact.interestTag}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono">
                    Ping: {activeContact.pingMs > 0 ? `${activeContact.pingMs}ms` : t.statusOffline}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono text-[10px] truncate">{activeContact.clientInfo}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onTriggerColek}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-300 dark:border-amber-800 rounded transition-colors cursor-pointer whitespace-nowrap"
                >
                  <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>COLEK!</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleIgnoreSession(activeContact.id)}
                  className={`flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    activeContact.isIgnored
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                      : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937] hover:bg-amber-50 dark:hover:bg-amber-950/40'
                  }`}
                >
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                  <span>{activeContact.isIgnored ? t.unignoreBtn : t.ignoreBtn}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onToggleBlockPermanent(activeContact.id)}
                className="w-full flex items-center justify-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-white dark:bg-[#111827] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-[#E2E8F0] dark:border-[#1F2937] rounded transition-colors cursor-pointer"
              >
                <Ban className="w-3 h-3 shrink-0" />
                <span>
                  {activeContact.isBlocked ? t.unblockPermanentBtn : t.blockPermanentBtn}
                </span>
              </button>
            </div>

            {/* Log Transfer P2P */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t.p2pTransferLog}
                </span>
                <button
                  type="button"
                  onClick={onTriggerP2PFile}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded cursor-pointer whitespace-nowrap"
                >
                  <Paperclip className="w-3 h-3" />
                  <span>{t.sendFileBtn}</span>
                </button>
              </div>

              <div className="space-y-2 pt-1">
                {contactTransfers.map((tr) => (
                  <P2PTransferCard
                    key={tr.id}
                    transfer={tr}
                    compact
                    lang={lang}
                    onCancel={onCancelP2P}
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );

  return (
    <>
      <div className="hidden lg:block h-full shrink-0">{panelContent}</div>

      {isOpenOnMobileOrTablet && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex justify-end bg-slate-900/40"
          onClick={onCloseDrawer}
        >
          <div className="h-full" onClick={(e) => e.stopPropagation()}>
            {panelContent}
          </div>
        </div>
      )}
    </>
  );
};
