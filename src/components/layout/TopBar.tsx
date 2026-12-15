import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import type { AutoDriveBackupController } from '../../hooks/useAutoDriveBackup';
import type { ClassroomTimersController } from '../../hooks/useClassroomTimers';
import type { ThemeMode } from '../../hooks/useTheme';
import type {
  AcademicReminder,
  AppModuleId,
  ClassBundle,
  TeacherAccount,
  UserRole,
  WorkspaceLayoutConfig,
} from '../../types/nilai';
import { getSupabaseConfigInfo } from '../../services/centralSync';
import { DEFAULT_WORKSPACE_LAYOUT_CONFIG } from '../../utils/layoutConfig';
import { getSupabaseSyncDisplayState } from '../../utils/supabaseWorkspace';
import { CalendarClockPopup } from './CalendarClockPopup';
import { NAV_MODULES } from './Sidebar';

interface TopBarProps {
  activeModule: AppModuleId;
  activeClass: ClassBundle | null;
  totalClassCount?: number;
  user: User | null;
  userRole: UserRole;
  username?: string;
  workspaceEmail?: string | null;
  teacherAccount?: TeacherAccount | null;
  syncStatus?: 'idle' | 'local' | 'syncing' | 'synced' | 'error';
  isPasswordlessMode?: boolean;
  hasWorkspaceToken?: boolean;
  autoBackup?: AutoDriveBackupController;
  timers: ClassroomTimersController;
  theme: ThemeMode;
  layoutConfig?: WorkspaceLayoutConfig;
  centralSyncStatus?: 'loading' | 'syncing' | 'synced' | 'offline' | 'error';
  centralRevision?: number;
  centralUpdatedAt?: string;
  centralSyncError?: string | null;
  hasPendingCentralChanges?: boolean;
  supabaseRealtimeConnected?: boolean;
  isBrowserOnline?: boolean;
  isSupabaseConfigured?: boolean;
  supabaseUrl?: string;
  onReloadCentralDatabase?: () => void;
  onToggleTheme: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (module: AppModuleId) => void;
  onUpdateReminders: (reminders: AcademicReminder[]) => void;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onSignOut: () => void;
}

export function TopBar({
  activeModule,
  activeClass,
  totalClassCount = 0,
  user,
  userRole,
  username,
  workspaceEmail,
  teacherAccount,
  syncStatus = 'idle',
  isPasswordlessMode = false,
  hasWorkspaceToken = false,
  autoBackup,
  timers,
  theme,
  layoutConfig = DEFAULT_WORKSPACE_LAYOUT_CONFIG,
  centralSyncStatus = 'synced',
  centralRevision = 0,
  centralUpdatedAt = '',
  centralSyncError = null,
  hasPendingCentralChanges = false,
  supabaseRealtimeConnected = false,
  isBrowserOnline = true,
  isSupabaseConfigured,
  supabaseUrl,
  onReloadCentralDatabase,
  onToggleTheme,
  onOpenMobileMenu,
  onNavigate,
  onUpdateReminders,
  onChangePassword,
  onNotify,
  onSignOut,
}: TopBarProps) {
  const [now, setNow] = useState(() => new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [syncPopoverOpen, setSyncPopoverOpen] = useState(false);
  const syncPopoverRef = useRef<HTMLDivElement>(null);

  // Change password modal state (available to both Teacher & Admin)
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!syncPopoverOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        syncPopoverRef.current &&
        !syncPopoverRef.current.contains(event.target as Node)
      ) {
        setSyncPopoverOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSyncPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [syncPopoverOpen]);

  const currentTitle =
    activeModule === 'admin'
      ? 'Portal Admin Sekolah'
      : NAV_MODULES.find((m) => m.id === activeModule)?.label ?? 'Dashboard';

  const timeString = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const shortDateString = new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(now);

  const isAdmin = userRole === 'admin';
  const fallbackConfig = getSupabaseConfigInfo();
  const resolvedIsSupabaseConfigured =
    isSupabaseConfigured ?? fallbackConfig.isConfigured;
  const resolvedSupabaseUrl = supabaseUrl ?? fallbackConfig.url;

  const supabaseDisplay = getSupabaseSyncDisplayState({
    isConfigured: resolvedIsSupabaseConfigured,
    isBrowserOnline,
    syncStatus: centralSyncStatus,
    hasPendingChanges: hasPendingCentralChanges,
    revision: centralRevision,
    realtimeConnected: supabaseRealtimeConnected,
    errorMessage: centralSyncError,
  });

  const lastSyncedClock = (() => {
    if (!centralUpdatedAt) return 'Belum tercatat';
    const d = new Date(centralUpdatedAt);
    if (Number.isNaN(d.getTime()) || d.getTime() === 0) return 'Belum tercatat';
    return d.toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  })();

  const resolvedUsername = username || teacherAccount?.username || '';
  const accountLabel = isPasswordlessMode
    ? isAdmin
      ? workspaceEmail || 'Admin Sekolah'
      : activeClass?.meta.classIdentity.teacherName?.trim() ||
        activeClass?.meta.name ||
        'Guru Kelas'
    : isAdmin
    ? workspaceEmail || (resolvedUsername ? `@${resolvedUsername}` : 'Admin')
    : teacherAccount?.name || (resolvedUsername ? `@${resolvedUsername}` : user?.displayName || 'Guru');

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangePassword) return;
    if (newPassword.length < 6) {
      onNotify('error', 'Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify('error', 'Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setIsSavingPassword(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordModalOpen(false);
    } catch {
      // Error toast handled by parent handler
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 pt-3 sm:pt-4 px-4 sm:px-5 lg:px-6 no-print">
        <div className="max-w-[1440px] mx-auto bg-white/95 dark:bg-[#111A2E]/95 backdrop-blur rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-xs px-3 sm:px-5 py-2.5 flex items-center justify-between md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-2 sm:gap-4">
          {/* Zone 1: Mobile Menu + Active Module & Class Breadcrumb */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial md:justify-self-start">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
              aria-label="Buka navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {activeModule === 'admin'
                  ? 'Portal Admin Sekolah'
                  : activeClass
                  ? currentTitle
                  : isAdmin
                  ? 'Mulai Ruang Kerja'
                  : 'Ruang Kerja Guru'}
              </h1>
              {activeModule === 'admin' ? (
                <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  Seluruh Rombel · {totalClassCount} Kelas Terdaftar
                </div>
              ) : activeClass ? (
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                    {activeClass.meta.name}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">{activeClass.meta.phase}</span>
                  <span aria-hidden="true" className="hidden xl:inline">
                    ·
                  </span>
                  <span className="hidden xl:inline whitespace-nowrap">
                    Semester{' '}
                    {activeClass.meta.schoolIdentity.semester === '1'
                      ? '1 (Ganjil)'
                      : '2 (Genap)'}{' '}
                    {activeClass.meta.schoolIdentity.academicYear}
                  </span>
                </div>
              ) : (
                <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                  {isAdmin
                    ? 'Belum ada rombel · Buat kelas pertama atau buka Portal Admin'
                    : 'Belum ada kelas ditugaskan · Hubungi Admin sekolah'}
                </div>
              )}
            </div>
          </div>

          {/* Zone 2 (Top Center): Digital Clock -> Interactive Monthly Calendar & Timer */}
          {layoutConfig.chromeWidgets.topBarClockCalendar ? (
            <div className="md:justify-self-center shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!activeClass) {
                    onNavigate('timer');
                    return;
                  }
                  setCalendarOpen(true);
                }}
                aria-label="Buka kalender bulanan dan timer"
                title="Klik untuk membuka kalender bulanan interaktif & timer"
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl border border-slate-200/90 dark:border-slate-700 bg-[#F8FAFC] dark:bg-[#17223B] hover:bg-blue-50 dark:hover:bg-slate-800 hover:border-blue-300 dark:hover:border-blue-700 text-slate-900 dark:text-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0 hidden sm:inline" />
                <span className="font-mono text-xs sm:text-sm font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
                  {timeString}
                </span>
                <span aria-hidden="true" className="hidden lg:inline text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="hidden lg:inline text-xs font-medium text-slate-600 dark:text-slate-300">
                  {shortDateString}
                </span>
              </button>
            </div>
          ) : (
            <div className="hidden md:block" aria-hidden="true" />
          )}

          {/* Zone 3: Theme Toggle + Central DB Sync + Role Identity & Logout */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 md:justify-self-end">
            {layoutConfig.chromeWidgets.topBarThemeToggle && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Ubah ke tema terang' : 'Ubah ke tema gelap'}
                title={theme === 'dark' ? 'Tema Terang' : 'Tema Gelap'}
                aria-pressed={theme === 'dark'}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-600 shrink-0" />
                )}
                <span className="hidden md:inline">
                  {theme === 'dark' ? 'Terang' : 'Gelap'}
                </span>
              </button>
            )}

            {onReloadCentralDatabase && (
              <div className="relative shrink-0" ref={syncPopoverRef}>
                <button
                  type="button"
                  onClick={() => setSyncPopoverOpen((prev) => !prev)}
                  aria-expanded={syncPopoverOpen}
                  aria-haspopup="dialog"
                  title={`${supabaseDisplay.label} · Klik untuk detail sinkronisasi cloud`}
                  aria-label={`Status sinkronisasi cloud: ${supabaseDisplay.label}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    supabaseDisplay.tone === 'synced'
                      ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/75 dark:bg-emerald-950/35 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/45'
                      : supabaseDisplay.tone === 'syncing'
                      ? 'border-blue-200 dark:border-blue-800/70 bg-blue-50/85 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50'
                      : supabaseDisplay.tone === 'error'
                      ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                      : 'border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                  }`}
                >
                  <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                    {supabaseDisplay.tone === 'synced' && (
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60" />
                    )}
                    <span
                      className={`relative inline-flex rounded-full h-2 w-2 ${
                        supabaseDisplay.tone === 'synced'
                          ? 'bg-emerald-500'
                          : supabaseDisplay.tone === 'syncing'
                          ? 'bg-blue-600 animate-pulse'
                          : supabaseDisplay.tone === 'error'
                          ? 'bg-rose-500'
                          : 'bg-amber-500'
                      }`}
                    />
                  </span>

                  {supabaseDisplay.tone === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : supabaseDisplay.tone === 'synced' ? (
                    <Cloud className="w-3.5 h-3.5 shrink-0" />
                  ) : supabaseDisplay.tone === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 shrink-0" />
                  )}

                  <span className="hidden sm:inline font-mono tabular-nums text-[11px] sm:text-xs">
                    {supabaseDisplay.shortLabel}
                  </span>
                </button>

                {syncPopoverOpen && (
                  <div
                    role="dialog"
                    aria-label="Detail Status Penyimpanan Cloud Supabase"
                    className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111A2E] shadow-xl p-4 space-y-3 z-50 text-left"
                  >
                    <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                            supabaseDisplay.tone === 'synced'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                              : supabaseDisplay.tone === 'syncing'
                              ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400'
                              : supabaseDisplay.tone === 'error'
                              ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          <Database className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                            {supabaseDisplay.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            {supabaseDisplay.description}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSyncPopoverOpen(false)}
                        aria-label="Tutup status cloud"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                        <div className="text-slate-500 dark:text-slate-400">Revisi Cloud</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          #{centralRevision} · {totalClassCount} Kelas
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
                        <div className="text-slate-500 dark:text-slate-400">Sinkron Terakhir</div>
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                          {lastSyncedClock}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800 px-2.5 py-2 text-[11px] space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500 dark:text-slate-400">Koneksi Real-Time</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            supabaseRealtimeConnected
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : isBrowserOnline && resolvedIsSupabaseConfigured
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {supabaseRealtimeConnected && (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          )}
                          {supabaseRealtimeConnected
                            ? 'Realtime Push Aktif'
                            : isBrowserOnline && resolvedIsSupabaseConfigured
                            ? 'Auto-Sync 15d Aktif'
                            : !isBrowserOnline
                            ? 'Offline'
                            : 'Anon Key Belum Terpasang'}
                        </span>
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {resolvedSupabaseUrl}
                      </div>
                    </div>

                    {!resolvedIsSupabaseConfigured && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                        Untuk deployment <strong>Netlify</strong>, tambahkan{' '}
                        <code className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</code> di{' '}
                        <strong>Site configuration → Environment variables</strong> lalu lakukan{' '}
                        <strong>Clear cache and deploy site</strong>.
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={
                          centralSyncStatus === 'loading' ||
                          centralSyncStatus === 'syncing'
                        }
                        onClick={() => onReloadCentralDatabase()}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${
                            centralSyncStatus === 'loading' ||
                            centralSyncStatus === 'syncing'
                              ? 'animate-spin'
                              : ''
                          }`}
                        />
                        Sinkronkan Sekarang
                      </button>
                      {isAdmin && activeModule !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSyncPopoverOpen(false);
                            onNavigate('admin');
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          Detail DB
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {layoutConfig.chromeWidgets.topBarDriveStatus &&
              autoBackup &&
              (autoBackup.enabled || hasWorkspaceToken) && (
              <button
                type="button"
                onClick={() => onNavigate(isAdmin ? 'admin' : 'settings')}
                className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  autoBackup.enabled &&
                  (autoBackup.status === 'needs_reauth' || !hasWorkspaceToken)
                    ? 'border-amber-300 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : autoBackup.enabled
                    ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
                title="Buka pengaturan Backup Google Drive & Sheets"
              >
                {autoBackup.status === 'backing_up' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span className="hidden xl:inline">Menyimpan Drive...</span>
                  </>
                ) : autoBackup.enabled &&
                  (autoBackup.status === 'needs_reauth' || !hasWorkspaceToken) ? (
                  <>
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden xl:inline">Drive Perlu Hubung</span>
                  </>
                ) : autoBackup.enabled ? (
                  <>
                    <CloudUpload className="w-3.5 h-3.5 shrink-0" />
                    <span className="hidden xl:inline">Drive · 5m</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="hidden xl:inline">Drive Siap</span>
                  </>
                )}
              </button>
            )}

            {isAdmin && activeModule !== 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shrink-0"
                title="Kembali ke Portal Admin Sekolah"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">Portal Admin</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="hidden xl:flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wide ${
                    isAdmin
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-blue-700 dark:text-blue-400'
                  }`}
                >
                  {isAdmin ? 'Admin' : 'Guru'}
                </span>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span
                  className="font-semibold max-w-[165px] truncate"
                  title={`${accountLabel}${resolvedUsername ? ` (@${resolvedUsername})` : ''} (${
                    syncStatus === 'local'
                      ? 'Tersimpan Lokal di Perangkat'
                      : syncStatus === 'syncing'
                      ? 'Menyinkronkan...'
                      : syncStatus === 'error'
                      ? 'Sinkronisasi tertunda'
                      : 'Tersinkron ke Cloud'
                  })`}
                >
                  {accountLabel}
                </span>
              </div>

              {onChangePassword && (
                <button
                  type="button"
                  onClick={() => setPasswordModalOpen(true)}
                  aria-label="Ubah kata sandi"
                  title="Ubah Kata Sandi Akun"
                  className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden 2xl:inline">Sandimu</span>
                </button>
              )}

              <button
                type="button"
                onClick={onSignOut}
                aria-label={isPasswordlessMode ? 'Ganti peran atau kelas' : 'Keluar dari akun'}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:border-blue-200 dark:hover:border-blue-800 transition-colors whitespace-nowrap shrink-0"
                title={
                  isPasswordlessMode
                    ? 'Kembali ke halaman pilih peran & kelas'
                    : 'Keluar dan kembali ke halaman login'
                }
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {isPasswordlessMode ? 'Ganti Peran' : 'Keluar'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {activeClass && (
        <CalendarClockPopup
          open={calendarOpen}
          onClose={() => setCalendarOpen(false)}
          activeClass={activeClass}
          timers={timers}
          onOpenTimerPage={() => onNavigate('timer')}
          onUpdateReminders={onUpdateReminders}
          onNotify={onNotify}
        />
      )}

      {passwordModalOpen && onChangePassword && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px] no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="topbar-password-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingPassword) {
              setPasswordModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md bg-white dark:bg-[#111A2E] text-slate-900 dark:text-slate-100 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h2
                  id="topbar-password-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Ubah Kata Sandi Akun
                </h2>
              </div>
              <button
                type="button"
                disabled={isSavingPassword}
                onClick={() => setPasswordModalOpen(false)}
                aria-label="Tutup dialog"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPassword} className="p-6 space-y-4">
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Akun aktif: </span>
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  @{resolvedUsername || (isAdmin ? 'admin' : 'guru')}
                </strong>
              </div>

              <div>
                <label
                  htmlFor="topbar-current-pw"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Kata Sandi Saat Ini
                </label>
                <input
                  id="topbar-current-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="topbar-new-pw"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Kata Sandi Baru (Minimal 6 karakter)
                </label>
                <input
                  id="topbar-new-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="topbar-confirm-pw"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Konfirmasi Kata Sandi Baru
                </label>
                <input
                  id="topbar-confirm-pw"
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              >
                {showPasswords ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Sembunyikan kata sandi
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Tampilkan kata sandi
                  </>
                )}
              </button>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isSavingPassword}
                  onClick={() => setPasswordModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingPassword}
                  className="px-4 py-2 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                >
                  {isSavingPassword ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
