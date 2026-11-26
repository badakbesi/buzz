import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PictureInPicture2,
  PhoneOff,
  Radio,
  ShieldCheck,
  ChevronUp,
  ChevronDown,
  Volume2,
  Hand,
  Activity,
  Terminal,
} from 'lucide-react';
import { ActiveCallSession, Contact, Language, VoiceInputMode } from '../types';
import { TRANSLATIONS } from '../i18n';
import { formatCallDuration } from '../utils/sessionLogic';
import { getPresenceDotColor } from './ChatTabs';

interface VoiceVideoStageProps {
  callSession: ActiveCallSession;
  currentUser: Contact;
  contacts: Contact[];
  lang: Language;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
  onTogglePiP: () => void;
  onToggleCollapseStage: () => void;
  onChangeVoiceInputMode: (mode: VoiceInputMode) => void;
  onSetPttPressed: (pressed: boolean) => void;
  onEndCall: () => void;
  onUserClick?: (contact: Contact, e: React.MouseEvent) => void;
}

export const VoiceVideoStage: React.FC<VoiceVideoStageProps> = ({
  callSession,
  currentUser,
  contacts,
  lang,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onTogglePiP,
  onToggleCollapseStage,
  onChangeVoiceInputMode,
  onSetPttPressed,
  onEndCall,
  onUserClick,
}) => {
  const t = TRANSLATIONS[lang];
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [hasHardwareCamera, setHasHardwareCamera] = useState<boolean>(false);

  // Request real hardware camera/mic stream via navigator.mediaDevices.getUserMedia when camera is toggled on
  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
      setHasHardwareCamera(false);
    };

    if (!callSession.isCameraOn) {
      stopStream();
      return;
    }

    if (
      typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
    ) {
      navigator.mediaDevices
        .getUserMedia({ video: true, audio: false })
        .then((stream) => {
          if (cancelled) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          mediaStreamRef.current = stream;
          setHasHardwareCamera(true);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        })
        .catch(() => {
          // Graceful fallback to simulated camera view if no webcam or permission denied
          if (!cancelled) {
            setHasHardwareCamera(false);
          }
        });
    }

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [callSession.isCameraOn]);

  const allContacts = [currentUser, ...contacts];
  const participants = callSession.participantIds
    .map((id) => allContacts.find((c) => c.id === id))
    .filter((c): c is Contact => Boolean(c));

  const isMeSpeaking =
    callSession.speakingIds.includes('me') ||
    (callSession.voiceInputMode === 'ptt' && callSession.isPttPressed && !callSession.isMicMuted);

  return (
    <section
      aria-label="Voice and Video Call Stage"
      className="bg-white dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1F2937] select-none shrink-0"
    >
      {/* 1. Stage Header Strip */}
      <div className="px-3.5 py-2 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10B981]" />
          </span>

          <span className="text-xs font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate">
            {callSession.title}
          </span>

          <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            <ShieldCheck className="w-3 h-3 text-[#10B981]" />
            <span>{t.callStatusConnected}</span>
          </span>

          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800">
            {callSession.codecLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono text-xs font-bold text-[#10B981] bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded">
            {formatCallDuration(callSession.durationSec)}
          </span>

          <button
            type="button"
            onClick={onTogglePiP}
            title={t.pipModeBtn}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F172A] dark:text-[#F8FAFC] bg-white dark:bg-[#111827] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] rounded cursor-pointer"
          >
            <PictureInPicture2 className="w-3.5 h-3.5 text-[#0284C7]" />
            <span className="hidden sm:inline">{t.pipModeBtn}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCollapseStage}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded cursor-pointer"
          >
            <span>{callSession.isStageCollapsed ? t.expandStageBtn : t.collapseStageBtn}</span>
            {callSession.isStageCollapsed ? (
              <ChevronDown className="w-3 h-3" />
            ) : (
              <ChevronUp className="w-3 h-3" />
            )}
          </button>
        </div>
      </div>

      {/* 2. Collapsible Stage Body */}
      {!callSession.isStageCollapsed && (
        <div className="p-3 space-y-3 bg-[#F8FAFC]/70 dark:bg-[#0B0F19]/90">
          {/* Optional Screen Share Viewport */}
          {callSession.isScreenSharing && (
            <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 border border-[#0284C7] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-sky-300 shrink-0">
                  <Terminal className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold font-mono text-sky-300 truncate">
                    {t.screenShareActiveLabel}
                  </p>
                  <p className="text-[10px] font-mono text-slate-400 truncate">
                    $ cargo run --release --features webrtc-p2p-opus // 60 FPS • 1080p • 0% packet loss
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleScreenShare}
                className="px-2.5 py-1 rounded text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white shrink-0 cursor-pointer"
              >
                {t.stopScreenShareBtn}
              </button>
            </div>
          )}

          {/* Participant Grid (1-on-1 or Community Lounge Grid) */}
          <div
            className={`grid gap-2.5 ${
              participants.length <= 2
                ? 'grid-cols-2'
                : participants.length === 3
                ? 'grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-4'
            }`}
          >
            {participants.map((participant) => {
              const isMe = participant.id === 'me';
              const isSpeaking = isMe
                ? isMeSpeaking
                : callSession.speakingIds.includes(participant.id) && !participant.isIgnored;
              const isVideoOn = isMe
                ? callSession.isCameraOn
                : callSession.videoEnabledIds.includes(participant.id);
              const isMuted = isMe
                ? callSession.isMicMuted ||
                  (callSession.voiceInputMode === 'ptt' && !callSession.isPttPressed)
                : Boolean(participant.isIgnored);

              return (
                <div
                  key={participant.id}
                  onClick={(e) => {
                    if (!isMe && onUserClick) onUserClick(participant, e);
                  }}
                  className={`relative rounded-lg border p-2.5 flex flex-col justify-between min-h-[112px] transition-all overflow-hidden ${
                    !isMe ? 'cursor-pointer' : ''
                  } ${
                    isSpeaking
                      ? 'bg-white dark:bg-[#111827] border-[#10B981] ring-2 ring-[#10B981]/70 shadow-sm'
                      : 'bg-white dark:bg-[#111827] border-[#E2E8F0] dark:border-[#1F2937]'
                  }`}
                >
                  {/* Video Feed or Simulated Camera Backdrop */}
                  {isVideoOn && (
                    <div className="absolute inset-0 bg-slate-900 flex items-center justify-center overflow-hidden">
                      {isMe && hasHardwareCamera ? (
                        <video
                          ref={localVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-sky-950 flex flex-col items-center justify-center p-2">
                          <div
                            style={{
                              backgroundColor: participant.pastelBg,
                              color: participant.pastelText,
                              borderColor: participant.pastelBorder,
                            }}
                            className={`w-11 h-11 rounded-full border-2 flex items-center justify-center font-bold text-xs ${
                              isSpeaking ? 'ring-4 ring-[#10B981] animate-pulse' : ''
                            }`}
                          >
                            {participant.avatarInitials}
                          </div>
                          <span className="mt-1 text-[9px] font-mono text-sky-300 bg-black/40 px-1.5 py-0.5 rounded">
                            {isMe ? t.cameraSimulatedFallback : 'VP9 HD • 30fps'}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Top Row: City/Ping & Active Speaker / Mic Badge */}
                  <div className="relative z-10 flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isVideoOn
                          ? 'bg-black/55 text-slate-100'
                          : 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#64748B] dark:text-[#94A3B8] border border-[#E2E8F0] dark:border-[#1F2937]'
                      }`}
                    >
                      {participant.pingMs || 14}ms
                    </span>

                    <div className="flex items-center gap-1">
                      {isSpeaking ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#10B981] text-white">
                          <Volume2 className="w-3 h-3 animate-bounce" />
                          <span className="hidden sm:inline">{t.speakingNowBadge}</span>
                        </span>
                      ) : isMuted ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          <MicOff className="w-3 h-3" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] text-[#10B981] bg-emerald-50 dark:bg-emerald-950/60">
                          <Mic className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Center Avatar with Active Speaker Ring (when video is off) */}
                  {!isVideoOn && (
                    <div className="relative z-10 my-1.5 flex items-center justify-center">
                      <div className="relative">
                        <div
                          style={{
                            backgroundColor: participant.pastelBg,
                            color: participant.pastelText,
                            borderColor: participant.pastelBorder,
                          }}
                          className={`w-11 h-11 rounded-full border-2 flex items-center justify-center font-bold text-xs transition-transform ${
                            isSpeaking
                              ? 'ring-4 ring-[#10B981]/50 scale-105'
                              : ''
                          }`}
                        >
                          {participant.avatarInitials}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                            participant.status
                          )}`}
                        />
                      </div>
                    </div>
                  )}

                  {/* Bottom Row: Handle & Role */}
                  <div className="relative z-10 flex items-center justify-between gap-1 pt-1">
                    <span
                      className={`text-xs font-bold font-mono truncate ${
                        isVideoOn
                          ? 'text-white bg-black/55 px-1.5 py-0.5 rounded'
                          : 'text-[#0F172A] dark:text-[#F8FAFC]'
                      }`}
                    >
                      @{participant.username} {isMe ? t.youBadge : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 3. Classic Community Voice Input Mode Bar (Voice Activity vs Push-to-Talk) & Call Controls */}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            {/* Left: Voice Activity vs Push-to-Talk Mode Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Voice input mode"
                className="inline-flex items-center p-0.5 rounded-md bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937]"
              >
                <button
                  type="button"
                  onClick={() => onChangeVoiceInputMode('voice-activity')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    callSession.voiceInputMode === 'voice-activity'
                      ? 'bg-[#0284C7] text-white font-semibold'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <Activity className="w-3 h-3" />
                  <span>{t.voiceActivityModeBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeVoiceInputMode('ptt')}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    callSession.voiceInputMode === 'ptt'
                      ? 'bg-[#0284C7] text-white font-semibold'
                      : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
                  }`}
                >
                  <Hand className="w-3 h-3" />
                  <span>{t.pttModeBtn}</span>
                </button>
              </div>

              {callSession.voiceInputMode === 'ptt' && (
                <button
                  type="button"
                  onMouseDown={() => onSetPttPressed(true)}
                  onMouseUp={() => onSetPttPressed(false)}
                  onMouseLeave={() => onSetPttPressed(false)}
                  onTouchStart={() => onSetPttPressed(true)}
                  onTouchEnd={() => onSetPttPressed(false)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border transition-all cursor-pointer ${
                    callSession.isPttPressed
                      ? 'bg-[#10B981] text-white border-[#10B981] ring-2 ring-emerald-400/50'
                      : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>
                    {callSession.isPttPressed ? t.pttTransmittingBadge : t.pttHoldHint}
                  </span>
                </button>
              )}
            </div>

            {/* Right: Hardware & Session Control Buttons */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleMic}
                aria-label={callSession.isMicMuted ? t.micUnmuteBtn : t.micMuteBtn}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  callSession.isMicMuted
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {callSession.isMicMuted ? (
                  <>
                    <MicOff className="w-3.5 h-3.5 text-amber-600" />
                    <span className="hidden sm:inline">{t.micUnmuteBtn}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-[#10B981]" />
                    <span className="hidden sm:inline">{t.micMuteBtn}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleCamera}
                aria-label={callSession.isCameraOn ? t.cameraOffBtn : t.cameraOnBtn}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  callSession.isCameraOn
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {callSession.isCameraOn ? (
                  <>
                    <Video className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.cameraOffBtn}</span>
                  </>
                ) : (
                  <>
                    <VideoOff className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.cameraOnBtn}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onToggleScreenShare}
                aria-label={
                  callSession.isScreenSharing ? t.stopScreenShareBtn : t.screenShareBtn
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                  callSession.isScreenSharing
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <MonitorUp className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  {callSession.isScreenSharing ? t.stopScreenShareBtn : t.screenShareBtn}
                </span>
              </button>

              <button
                type="button"
                onClick={onEndCall}
                aria-label={
                  callSession.mode === 'group' ? t.leaveVoiceLoungeBtn : t.endCallBtn
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-[#EF4444] hover:bg-rose-600 transition-colors cursor-pointer shadow-2xs"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>
                  {callSession.mode === 'group' ? t.leaveVoiceLoungeBtn : t.endCallBtn}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
