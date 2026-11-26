import React, { useState } from 'react';
import {
  Phone,
  Video,
  MessageSquareOff,
  ShieldCheck,
  Radio,
  X,
} from 'lucide-react';
import { IncomingCallOffer, Language } from '../types';
import { TRANSLATIONS } from '../i18n';
import { getPresenceDotColor } from './ChatTabs';

interface IncomingCallModalProps {
  offer: IncomingCallOffer | null;
  lang: Language;
  onAcceptVoice: (offer: IncomingCallOffer) => void;
  onAcceptVideo: (offer: IncomingCallOffer) => void;
  onDeclineWithMessage: (offer: IncomingCallOffer, message: string) => void;
  onDismiss: () => void;
}

const QUICK_DECLINE_MESSAGES = {
  id: [
    'Maaf, sedang fokus/rapat sebentar. Nanti saya hubungi balik ya! 🙏',
    'Lagi di perjalanan / sinyal kurang stabil, chat lewat teks dulu ya ☕',
    'Tunggu 5 menit ya, lagi kompilasi kode sebentar 💻',
  ],
  en: [
    'Sorry, in a quick meeting right now. Will call you back shortly! 🙏',
    'Currently on the move, please message me via text first ☕',
    'Give me 5 minutes, finishing up a build right now 💻',
  ],
};

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  offer,
  lang,
  onAcceptVoice,
  onAcceptVideo,
  onDeclineWithMessage,
  onDismiss,
}) => {
  const t = TRANSLATIONS[lang];
  const [selectedQuickMsg, setSelectedQuickMsg] = useState<string>(
    QUICK_DECLINE_MESSAGES[lang][0]
  );

  if (!offer) return null;

  const { caller } = offer;
  const presets = QUICK_DECLINE_MESSAGES[lang];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 select-none"
      onClick={onDismiss}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.incomingCallBadge}
        className="w-full max-w-md bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Strip */}
        <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#10B981]" />
            </span>
            <span className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.incomingCallBadge}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800">
              Opus 48kbps • {caller.pingMs || 14}ms
            </span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label={t.close}
              className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Caller Identity Card */}
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="relative shrink-0">
              <div
                style={{
                  backgroundColor: caller.pastelBg,
                  color: caller.pastelText,
                  borderColor: caller.pastelBorder,
                }}
                className="w-14 h-14 rounded-xl border-2 flex items-center justify-center font-bold text-lg ring-4 ring-emerald-500/25"
              >
                {caller.avatarInitials}
              </div>
              <span
                className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                  caller.status
                )}`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  @{caller.username}
                </h3>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  P2P Direct
                </span>
              </div>
              <p className="text-xs font-medium text-[#0F172A] dark:text-slate-200 truncate">
                {caller.displayName} · {caller.cityTag}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1 mt-0.5">
                <Radio className="w-3 h-3 text-[#10B981] shrink-0" />
                <span className="truncate">{t.incomingCallSub}</span>
              </p>
            </div>
          </div>

          {/* Primary Accept Buttons: Terima Suara & Terima dengan Video */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onAcceptVoice(offer)}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#10B981] hover:bg-emerald-600 transition-colors cursor-pointer shadow-2xs"
            >
              <Phone className="w-4 h-4 shrink-0" />
              <span>{t.acceptVoiceBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => onAcceptVideo(offer)}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer shadow-2xs"
            >
              <Video className="w-4 h-4 shrink-0" />
              <span>{t.acceptVideoBtn}</span>
            </button>
          </div>

          {/* Decline with Quick Reply Section */}
          <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#1F2937] space-y-2">
            <label className="block text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
              {t.declineQuickMsgBtn}:
            </label>
            <select
              value={selectedQuickMsg}
              onChange={(e) => setSelectedQuickMsg(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#0284C7]"
            >
              {presets.map((msg, idx) => (
                <option key={idx} value={msg}>
                  {msg}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onDeclineWithMessage(offer, selectedQuickMsg)}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 transition-colors cursor-pointer"
            >
              <MessageSquareOff className="w-3.5 h-3.5 shrink-0" />
              <span>{t.declineQuickMsgBtn}</span>
            </button>
          </div>
        </div>

        {/* Footer Security Note */}
        <div className="px-4 py-2 bg-[#F8FAFC] dark:bg-[#0B0F19] border-t border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
          <span className="flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
            <span>DTLS-SRTP End-to-End Encrypted</span>
          </span>
          <span>Zero Relay Storage</span>
        </div>
      </div>
    </div>
  );
};
