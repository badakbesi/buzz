import React, { useState } from 'react';
import {
  Sun,
  Moon,
  Languages,
  Eye,
  EyeOff,
  Terminal,
  ShieldCheck,
  UserCheck,
  Zap,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { AccountType, Language, PresenceStatus, ThemeMode } from '../types';
import { PASTEL_AVATAR_PRESETS } from '../mockData';
import { TRANSLATIONS } from '../i18n';
import {
  getInitialsFromHandle,
  validateGuestAuth,
  validateRegisteredAuth,
  filterAllowedGuestStatus,
} from '../utils/sessionLogic';

export interface AuthSuccessPayload {
  accountType: AccountType;
  username: string;
  displayName: string;
  cityTag: string;
  interestTag: string;
  status: PresenceStatus;
  statusMessage: string;
  pastelBg: string;
  pastelText: string;
  pastelBorder: string;
  rememberSession: boolean;
}

/** Permintaan masuk ke buzz-server (Q202c3a): dijawab null bila berhasil, atau teks galat untuk ditampilkan. */
export interface PermintaanMasuk {
  mode: 'masuk' | 'daftar' | 'tamu';
  handle: string;
  sandi: string;
  ingat: boolean;
  nama: string;
  kota: string;
  minat: string;
  status: PresenceStatus;
  warna: string;
}

interface AuthGateScreenProps {
  theme: ThemeMode;
  lang: Language;
  savedHandle?: string;
  savedStatus?: PresenceStatus;
  savedStatusMessage?: string;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onAuthenticated: (payload: AuthSuccessPayload) => void;
  /** Mode server: masuk lewat buzz-server, bukan data tiruan. */
  onServerAuth?: (req: PermintaanMasuk) => Promise<string | null>;
}

export const AuthGateScreen: React.FC<AuthGateScreenProps> = ({
  theme,
  lang,
  savedHandle,
  savedStatus = 'online',
  savedStatusMessage,
  onToggleTheme,
  onToggleLang,
  onAuthenticated,
  onServerAuth,
}) => {
  const t = TRANSLATIONS[lang];

  // Active tab: 'registered' (Tab 1) or 'guest' (Tab 2)
  const [activeTab, setActiveTab] = useState<'registered' | 'guest'>('registered');
  // Sub-mode inside Tab 1: 'login' or 'register' ("Klaim Handle Baru")
  const [isClaimingHandle, setIsClaimingHandle] = useState<boolean>(false);

  // Tab 1 (Registered Login / Register) state
  const [handleInput, setHandleInput] = useState<string>(
    onServerAuth ? savedHandle || '' : savedHandle || '@Ratu'
  );
  const [passwordInput, setPasswordInput] = useState<string>(onServerAuth ? '' : 'nusantara');
  const [sibuk, setSibuk] = useState<boolean>(false);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [rememberSession, setRememberSession] = useState<boolean>(true);
  const [cityInput, setCityInput] = useState<string>('Jakarta');
  const [interestInput, setInterestInput] = useState<string>('Arsitektur Sistem & Kopi');

  // Tab 2 (Instant Guest / IRC Style) state
  const [guestNickname, setGuestNickname] = useState<string>(onServerAuth ? '' : 'Tamu_Nusantara');
  const [guestStatus, setGuestStatus] = useState<'online' | 'invisible'>(
    filterAllowedGuestStatus(savedStatus)
  );

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRegisteredSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const validation = validateRegisteredAuth(
      handleInput,
      passwordInput,
      isClaimingHandle
    );

    if (!validation.valid) {
      setErrorMessage(lang === 'id' ? validation.errorId || '' : validation.errorEn || '');
      return;
    }

    const preset = PASTEL_AVATAR_PRESETS[0];
    if (onServerAuth) {
      if (sibuk) return;
      setSibuk(true);
      void onServerAuth({
        mode: isClaimingHandle ? 'daftar' : 'masuk',
        handle: validation.sanitizedHandle,
        sandi: passwordInput,
        ingat: rememberSession,
        nama: validation.sanitizedHandle.replace(/_/g, ' '),
        kota: cityInput.trim(),
        minat: interestInput.trim(),
        status: savedStatus === 'offline' ? 'online' : savedStatus,
        warna: preset.bg,
      }).then((galat) => {
        setSibuk(false);
        if (galat) setErrorMessage(galat);
      });
      return;
    }
    onAuthenticated({
      accountType: 'registered',
      username: validation.sanitizedHandle,
      displayName: validation.sanitizedHandle.replace(/_/g, ' '),
      cityTag: cityInput.trim() || 'Jakarta',
      interestTag: interestInput.trim() || 'Komunitas',
      status: savedStatus === 'offline' ? 'online' : savedStatus,
      statusMessage:
        savedStatusMessage ||
        (isClaimingHandle
          ? 'Handle baru terdaftar di jaringan Buzz ⚡'
          : 'Ngopi sore sambil pantau ruang #Lobi-Nusantara ☕'),
      pastelBg: preset.bg,
      pastelText: preset.text,
      pastelBorder: preset.border,
      rememberSession,
    });
  };

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const validation = validateGuestAuth(guestNickname);
    if (!validation.valid) {
      setErrorMessage(lang === 'id' ? validation.errorId || '' : validation.errorEn || '');
      return;
    }

    const preset = PASTEL_AVATAR_PRESETS[2];
    if (onServerAuth) {
      if (sibuk) return;
      setSibuk(true);
      void onServerAuth({
        mode: 'tamu',
        handle: validation.sanitizedHandle,
        sandi: '',
        ingat: false,
        nama: validation.sanitizedHandle,
        kota: '',
        minat: '',
        status: guestStatus,
        warna: preset.bg,
      }).then((galat) => {
        setSibuk(false);
        if (galat) setErrorMessage(galat);
      });
      return;
    }
    onAuthenticated({
      accountType: 'guest',
      username: validation.sanitizedHandle,
      displayName: `${validation.sanitizedHandle.replace(/_/g, ' ')} (Guest)`,
      cityTag: 'Lobi Tamu',
      interestTag: 'IRC Guest',
      status: guestStatus,
      statusMessage:
        lang === 'id'
          ? 'Masuk sebagai Tamu Instan — menyapa dari lobi 👋'
          : 'Connected via Instant Guest — saying hello from the lobby 👋',
      pastelBg: preset.bg,
      pastelText: preset.text,
      pastelBorder: preset.border,
      rememberSession: false,
    });
  };

  const previewHandle =
    activeTab === 'registered' ? handleInput || '@Ratu' : guestNickname || 'Tamu';

  return (
    <div className="min-h-screen w-screen flex flex-col justify-between bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC] select-none relative overflow-y-auto">
      {/* Subtle 3% geometric dot matrix background */}
      <div
        aria-hidden="true"
        style={{
          backgroundImage: `radial-gradient(currentColor 1px, transparent 1px)`,
          backgroundSize: '20px 20px',
        }}
        className="fixed inset-0 text-slate-900 dark:text-slate-100 opacity-[0.03] pointer-events-none"
      />

      {/* Top Bar: Brand Identity + Theme & Language Toggles in Top-Right */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-2 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-[#0284C7] text-white flex items-center justify-center font-mono font-bold text-sm shadow-2xs">
            NC
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-sm tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Buzz
              </span>
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                v2.4 • Tauri / Web / PWA
              </span>
            </div>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] hidden sm:block">
              {t.authSubtitle}
            </p>
          </div>
        </div>

        {/* Top-Right Controls: Language (ID/EN) & Theme (Sun/Moon) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            title={t.langSwitchTitle}
            aria-label={t.langSwitchTitle}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#1F2937] hover:border-[#0284C7] transition-colors cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{lang === 'id' ? 'ID • Indonesia' : 'EN • English'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? t.themeLightTitle : t.themeDarkTitle}
            aria-label={theme === 'dark' ? t.themeLightTitle : t.themeDarkTitle}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#1F2937] hover:border-[#0284C7] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#0284C7]" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Centered Compact Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-[430px] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-xl shadow-lg overflow-hidden">
          {/* Card Header Banner */}
          <div className="px-5 py-4 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Terminal className="w-4 h-4 text-[#0284C7] shrink-0" />
                <h1 className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {t.entryModalTitle}
                </h1>
              </div>
              <p className="text-[11px] font-mono text-[#10B981] mt-0.5">
                ● Gate Node: id-jkt-01.buzz.net (14ms)
              </p>
            </div>

            {/* Live Deterministic Initials Avatar Preview */}
            <div className="w-10 h-10 rounded-lg bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] flex items-center justify-center font-mono font-bold text-xs shrink-0">
              {getInitialsFromHandle(previewHandle)}
            </div>
          </div>

          {/* 2 Entry Tabs in One Compact Card */}
          <div
            role="tablist"
            aria-label="Metode masuk jaringan"
            className="grid grid-cols-2 p-1.5 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'registered'}
              onClick={() => {
                setActiveTab('registered');
                setErrorMessage(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'registered'
                  ? 'bg-[#0284C7] text-white shadow-2xs'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{t.authTabRegistered}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'guest'}
              onClick={() => {
                setActiveTab('guest');
                setErrorMessage(null);
              }}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeTab === 'guest'
                  ? 'bg-[#0284C7] text-white shadow-2xs'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" />
              <span>{t.authTabGuest}</span>
            </button>
          </div>

          {/* Validation Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              className="mx-5 mt-4 p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* TAB 1: AKUN TERDAFTAR (LOGIN / KLAIM HANDLE BARU) */}
          {activeTab === 'registered' ? (
            <form onSubmit={handleRegisteredSubmit} className="p-5 space-y-3.5">
              {isClaimingHandle && (
                <div className="p-2.5 rounded-md bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/80">
                  <p className="text-xs font-bold text-[#0284C7] dark:text-sky-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t.authRegisterHeader}</span>
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {t.authRegisterSub}
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-handle-input"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1"
                >
                  {t.authHandleLabel}
                </label>
                <input
                  id="auth-handle-input"
                  type="text"
                  value={handleInput}
                  onChange={(e) => setHandleInput(e.target.value)}
                  placeholder={t.authHandlePlaceholder}
                  autoFocus
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#111827] focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password-input"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1"
                >
                  {t.authPasswordLabel}
                </label>
                <div className="relative">
                  <input
                    id="auth-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={t.authPasswordPlaceholder}
                    className="w-full pl-3 pr-9 py-2 text-xs font-mono bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#111827] focus:border-[#0284C7]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    title={showPassword ? t.authHidePasswordTitle : t.authShowPasswordTitle}
                    aria-label={showPassword ? t.authHidePasswordTitle : t.authShowPasswordTitle}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {isClaimingHandle && (
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1">
                    {t.authCityInterestOptionalLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={cityInput}
                      onChange={(e) => setCityInput(e.target.value)}
                      placeholder={t.authCityPlaceholder}
                      className="px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#0284C7]"
                    />
                    <input
                      type="text"
                      value={interestInput}
                      onChange={(e) => setInterestInput(e.target.value)}
                      placeholder={t.authInterestPlaceholder}
                      className="px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none focus:border-[#0284C7]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-[#64748B] dark:text-[#94A3B8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberSession}
                    onChange={(e) => setRememberSession(e.target.checked)}
                    className="rounded border-slate-300 text-[#0284C7] focus:ring-[#0284C7]"
                  />
                  <span>{t.authRememberSession}</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={sibuk}
                className="w-full py-2.5 px-4 rounded-md text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {isClaimingHandle ? t.authRegisterSubmitBtn : t.authLoginSubmitBtn}
                </span>
              </button>

              <div className="pt-2 border-t border-[#E2E8F0] dark:border-[#1F2937] flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsClaimingHandle((prev) => !prev);
                    setErrorMessage(null);
                  }}
                  className="text-xs font-medium text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  {isClaimingHandle
                    ? t.authBackToLoginPrompt
                    : t.authClaimNewHandlePrompt}
                </button>
                <span className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                  {t.authDemoHint}
                </span>
              </div>
            </form>
          ) : (
            /* TAB 2: MASUK TAMU INSTAN (GUEST / IRC STYLE) */
            <form onSubmit={handleGuestSubmit} className="p-5 space-y-3.5">
              <div>
                <label
                  htmlFor="auth-guest-nickname"
                  className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1"
                >
                  {t.authGuestNicknameLabel}
                </label>
                <input
                  id="auth-guest-nickname"
                  type="text"
                  value={guestNickname}
                  onChange={(e) => setGuestNickname(e.target.value)}
                  placeholder={t.authGuestNicknamePlaceholder}
                  autoFocus
                  className="w-full px-3 py-2 text-xs font-mono bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#111827] focus:border-[#0284C7]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5">
                  {t.authGuestInitialStatusLabel}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGuestStatus('online')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                      guestStatus === 'online'
                        ? 'bg-sky-50 dark:bg-sky-950/60 border-[#0284C7] text-[#0284C7] dark:text-sky-300 font-semibold'
                        : 'bg-[#F8FAFC] dark:bg-[#0B0F19] border-[#E2E8F0] dark:border-[#1F2937] text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                    <span>{t.statusOnline}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setGuestStatus('invisible')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                      guestStatus === 'invisible'
                        ? 'bg-sky-50 dark:bg-sky-950/60 border-[#0284C7] text-[#0284C7] dark:text-sky-300 font-semibold'
                        : 'bg-[#F8FAFC] dark:bg-[#0B0F19] border-[#E2E8F0] dark:border-[#1F2937] text-[#64748B] dark:text-[#94A3B8]'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-[#94A3B8]" />
                    <span>{t.statusInvisible}</span>
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={sibuk}
                className="w-full py-2.5 px-4 rounded-md text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 disabled:cursor-wait transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
              >
                <Zap className="w-4 h-4" />
                <span>{t.authGuestEnterLobbyBtn}</span>
              </button>

              <p className="text-[11px] text-center text-[#64748B] dark:text-[#94A3B8] italic pt-1">
                "{t.authGuestEphemeralNotice}"
              </p>
            </form>
          )}
        </div>
      </main>

      {/* Compact Footer Telemetry */}
      <footer className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-[#94A3B8]">
        <span className="font-mono">
          {lang === 'id'
            ? '● Protokol: WebSocket • Pesan disimpan di server Buzz, tanpa enkripsi ujung-ke-ujung'
            : '● Protocol: WebSocket • Messages are stored on the Buzz server, not end-to-end encrypted'}
        </span>
        <span className="font-mono">
          Terinspirasi oleh Nimbuzz • mig33 • mIRC
        </span>
      </footer>
    </div>
  );
};
