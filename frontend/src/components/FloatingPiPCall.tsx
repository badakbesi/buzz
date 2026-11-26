import React from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Maximize2,
  PhoneOff,
  Radio,
  MonitorUp,
} from 'lucide-react';
import { ActiveCallSession, Contact, Language } from '../types';
import { TRANSLATIONS } from '../i18n';
import { formatCallDuration } from '../utils/sessionLogic';

interface FloatingPiPCallProps {
  callSession: ActiveCallSession | null;
  currentUser: Contact;
  contacts: Contact[];
  lang: Language;
  onRestoreStage: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onEndCall: () => void;
}

export const FloatingPiPCall: React.FC<FloatingPiPCallProps> = ({
  callSession,
  currentUser,
  contacts,
  lang,
  onRestoreStage,
  onToggleMic,
  onToggleCamera,
  onEndCall,
}) => {
  const t = TRANSLATIONS[lang];

  if (!callSession || !callSession.isPiP) return null;

  const allContacts = [currentUser, ...contacts];
  const participants = callSession.participantIds
    .map((id) => allContacts.find((c) => c.id === id))
    .filter((c): c is Contact => Boolean(c));

  const activeSpeaker =
    participants.find((p) => callSession.speakingIds.includes(p.id)) ||
    participants.find((p) => p.id !== 'me') ||
    currentUser;

  return (
    <div
      role="region"
      aria-label="Picture-in-Picture Active Call"
      className="fixed bottom-14 md:bottom-4 right-4 z-40 w-72 bg-white dark:bg-[#111827] border border-[#0284C7] rounded-xl shadow-2xl overflow-hidden select-none"
    >
      {/* Top Bar */}
      <div className="px-3 py-2 bg-[#0284C7] text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Radio className="w-3.5 h-3.5 text-emerald-300 animate-pulse shrink-0" />
          <span className="text-xs font-bold font-mono truncate">{callSession.title}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[11px] font-mono bg-black/25 px-1.5 py-0.5 rounded">
            {formatCallDuration(callSession.durationSec)}
          </span>
          <button
            type="button"
            onClick={onRestoreStage}
            title={t.restoreFromPipBtn}
            aria-label={t.restoreFromPipBtn}
            className="p-1 rounded bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Mini Stage Content */}
      <div className="p-3 bg-[#F8FAFC] dark:bg-[#0B0F19] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{
              backgroundColor: activeSpeaker.pastelBg,
              color: activeSpeaker.pastelText,
              borderColor: activeSpeaker.pastelBorder,
            }}
            className={`w-10 h-10 rounded-lg border flex items-center justify-center font-bold text-xs shrink-0 transition-all ${
              callSession.speakingIds.includes(activeSpeaker.id)
                ? 'ring-2 ring-[#10B981] scale-105'
                : ''
            }`}
          >
            {activeSpeaker.avatarInitials}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate">
              @{activeSpeaker.username}
            </p>
            <p className="text-[10px] font-mono text-[#10B981] truncate">
              {callSession.isScreenSharing ? (
                <span className="inline-flex items-center gap-1 text-[#0284C7] dark:text-sky-400">
                  <MonitorUp className="w-3 h-3" /> Screen Share
                </span>
              ) : (
                callSession.codecLabel
              )}
            </p>
          </div>
        </div>

        {/* Participant Stack */}
        <div className="flex -space-x-1.5 shrink-0">
          {participants.slice(0, 4).map((p) => (
            <div
              key={p.id}
              style={{
                backgroundColor: p.pastelBg,
                color: p.pastelText,
                borderColor: p.pastelBorder,
              }}
              className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold text-[9px] ${
                callSession.speakingIds.includes(p.id) ? 'ring-2 ring-[#10B981]' : ''
              }`}
              title={`@${p.username}`}
            >
              {p.avatarInitials}
            </div>
          ))}
        </div>
      </div>

      {/* Compact Control Strip */}
      <div className="px-3 py-2 bg-white dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={onToggleMic}
          title={callSession.isMicMuted ? t.micUnmuteBtn : t.micMuteBtn}
          className={`flex-1 py-1.5 px-2 rounded text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer border ${
            callSession.isMicMuted
              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              : 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
          }`}
        >
          {callSession.isMicMuted ? (
            <MicOff className="w-3.5 h-3.5" />
          ) : (
            <Mic className="w-3.5 h-3.5 text-[#10B981]" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleCamera}
          title={callSession.isCameraOn ? t.cameraOffBtn : t.cameraOnBtn}
          className={`flex-1 py-1.5 px-2 rounded text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer border ${
            callSession.isCameraOn
              ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border-[#0284C7]'
              : 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
          }`}
        >
          {callSession.isCameraOn ? (
            <Video className="w-3.5 h-3.5" />
          ) : (
            <VideoOff className="w-3.5 h-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onRestoreStage}
          className="py-1.5 px-2.5 rounded text-[11px] font-semibold bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0284C7] dark:text-sky-400 border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer"
        >
          {t.expandBtn}
        </button>

        <button
          type="button"
          onClick={onEndCall}
          title={t.endCallBtn}
          aria-label={t.endCallBtn}
          className="py-1.5 px-2.5 rounded text-[11px] font-semibold text-white bg-[#EF4444] hover:bg-rose-600 cursor-pointer flex items-center justify-center"
        >
          <PhoneOff className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
