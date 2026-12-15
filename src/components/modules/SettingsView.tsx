import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  CloudUpload,
  CopyPlus,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  HardDrive,
  ImagePlus,
  KeyRound,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Sun,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import type { AutoDriveBackupController } from '../../hooks/useAutoDriveBackup';
import type { ThemeMode } from '../../hooks/useTheme';
import { getWorkspaceAccessToken } from '../../services/firebase';
import {
  backupJsonToGoogleDrive,
  createAllClassesGoogleSheet,
  createFullDatabaseGoogleSheet,
  deleteDriveBackup,
  downloadDriveBackup,
  listDriveBackups,
  listDriveSpreadsheets,
  readAndParseGoogleSheet,
  readAndRestoreAllClassesGoogleSheet,
  updateAllClassesGoogleSheet,
  updateFullDatabaseGoogleSheet,
  type DriveFileInfo,
  type SheetExportResult,
} from '../../services/googleWorkspace';
import type {
  ClassBundle,
  ClassMetadata,
  MainDriveDatabaseRef,
  RaporTemplateStore,
  RoundingMode,
  SchoolIdentity,
  Semester,
  TeacherAccount,
  UserRole,
  WorkspaceBackupPayload,
  WorkspaceLayoutConfig,
} from '../../types/nilai';
import { filterDriveFilesForRole } from '../../utils/autoDriveBackup';
import {
  buildSingleClassBackupPayload,
  classifyDriveBackupFile,
  findMatchingClassInBackup,
  type RestoreBackupOptions,
} from '../../utils/backupRestore';
import { DEFAULT_WORKSPACE_LAYOUT_CONFIG } from '../../utils/layoutConfig';
import {
  formatSheetSyncSummary,
  hasSheetSyncChanges,
  type SheetSyncDiffSummary,
} from '../../utils/sheetsSync';
import { AutoDriveBackupCard } from '../common/AutoDriveBackupCard';
import { ClassBackupRestoreList } from '../common/ClassBackupRestoreList';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { GoogleOAuthOriginNotice } from '../common/GoogleOAuthOriginNotice';
import { GoogleSignInButton } from '../common/GoogleSignInButton';
import { SupabaseConnectionCard } from '../common/SupabaseConnectionCard';
import { getSupabaseConfigInfo } from '../../services/centralSync';
import { AcademicCalendarCard } from './AcademicCalendarCard';
import { WorkspaceDesignerCard } from './WorkspaceDesignerCard';

type SettingsSectionFilter = 'all' | 'database' | 'identity' | 'workspace';

interface SettingsViewProps {
  activeClass: ClassBundle;
  allClasses: ClassBundle[];
  raporTemplates: RaporTemplateStore;
  teacherAccounts?: TeacherAccount[];
  globalSchoolIdentity?: SchoolIdentity;
  user: User | null;
  userRole?: UserRole;
  username?: string;
  hasWorkspaceToken?: boolean;
  workspaceEmail?: string | null;
  autoBackup: AutoDriveBackupController;
  cloudSyncStatus?: 'idle' | 'local' | 'syncing' | 'synced' | 'error';
  isCloudSyncEnabled?: boolean;
  theme: ThemeMode;
  layoutConfig?: WorkspaceLayoutConfig;
  centralSyncStatus?: 'loading' | 'syncing' | 'synced' | 'offline' | 'error';
  centralRevision?: number;
  centralUpdatedAt?: string;
  centralSyncError?: string | null;
  mainDriveSource?: MainDriveDatabaseRef | null;
  onSetTheme: (theme: ThemeMode) => void;
  onChangeLayoutConfig?: (next: WorkspaceLayoutConfig) => void;
  onReloadCentralDatabase?: () => Promise<void> | void;
  onMigrateLocalToSupabase?: () => Promise<void> | void;
  onSetMainDriveSource?: (ref: MainDriveDatabaseRef | null) => Promise<void> | void;
  onPullMainDriveDatabase?: () => Promise<void> | void;
  onPushMainDriveDatabase?: () => Promise<void> | void;
  onUpdateClassMeta: (meta: ClassMetadata) => void;
  onApplyClassBundle: (bundle: ClassBundle) => void;
  onRestoreBackup: (
    payload: WorkspaceBackupPayload,
    options?: RestoreBackupOptions
  ) => boolean | void;
  onRequestCloneClass: () => void;
  onRequestClearClass: () => void;
  onRequestDeleteClass: () => void;
  onRequestGoogleSignIn: () => Promise<string | null>;
  onDisconnectGoogleWorkspace?: () => void;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void>;
  onManualCloudSync?: () => Promise<void>;
  onResetFullDatabase?: () => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

async function resizeLogoToDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar logo sekolah.'));
      el.src = objectUrl;
    });
    const maxDim = 200;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png', 0.9);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function SettingsView({
  activeClass,
  allClasses,
  raporTemplates,
  teacherAccounts,
  globalSchoolIdentity,
  user,
  userRole = 'teacher',
  username,
  hasWorkspaceToken = false,
  workspaceEmail = null,
  autoBackup,
  cloudSyncStatus = 'idle',
  isCloudSyncEnabled = true,
  theme,
  layoutConfig = DEFAULT_WORKSPACE_LAYOUT_CONFIG,
  centralSyncStatus = 'synced',
  centralRevision = 0,
  centralUpdatedAt,
  centralSyncError = null,
  mainDriveSource = null,
  onSetTheme,
  onChangeLayoutConfig,
  onReloadCentralDatabase,
  onMigrateLocalToSupabase,
  onSetMainDriveSource,
  onPullMainDriveDatabase,
  onPushMainDriveDatabase,
  onUpdateClassMeta,
  onApplyClassBundle,
  onRestoreBackup,
  onRequestCloneClass,
  onRequestClearClass,
  onRequestDeleteClass,
  onRequestGoogleSignIn,
  onDisconnectGoogleWorkspace,
  onChangePassword,
  onManualCloudSync,
  onResetFullDatabase,
  onNotify,
}: SettingsViewProps) {
  const isAdmin = userRole === 'admin';
  const [sectionFilter, setSectionFilter] = useState<SettingsSectionFilter>('all');
  const [driveFilter, setDriveFilter] = useState<'all' | 'sheets' | 'json'>('all');
  const [form, setForm] = useState<ClassMetadata>(activeClass.meta);
  const lastSyncedFormKeyRef = useRef<string>('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [pendingScopedRestore, setPendingScopedRestore] = useState<{
    payload: WorkspaceBackupPayload;
    sourceLabel: string;
    scope: 'all' | 'single';
    sourceClassId: string;
    targetClassId: string;
  } | null>(null);
  const [showDriveBackupConfirm, setShowDriveBackupConfirm] = useState(false);
  const [isDriveBusy, setIsDriveBusy] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileInfo[]>([]);
  const [hasLoadedDriveList, setHasLoadedDriveList] = useState(false);
  const [pendingDriveDelete, setPendingDriveDelete] = useState<DriveFileInfo | null>(
    null
  );
  const [showResetDbConfirm, setShowResetDbConfirm] = useState(false);
  const [isResettingDb, setIsResettingDb] = useState(false);
  const [showPullMainDriveConfirm, setShowPullMainDriveConfirm] = useState(false);
  const [showPushMainDriveConfirm, setShowPushMainDriveConfirm] = useState(false);
  const [isMainDriveBusy, setIsMainDriveBusy] = useState(false);

  // Google Sheets full-database Backup & CRUD state
  const [isSheetBusy, setIsSheetBusy] = useState(false);
  const [showCreateSheetConfirm, setShowCreateSheetConfirm] = useState(false);
  const [showCreateAllSheetsConfirm, setShowCreateAllSheetsConfirm] = useState(false);
  const [recentSheet, setRecentSheet] = useState<
    (SheetExportResult & { isAllClasses?: boolean }) | null
  >(null);
  const [pendingSheetUpdate, setPendingSheetUpdate] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [pendingSheetPull, setPendingSheetPull] = useState<{
    spreadsheetId: string;
    title: string;
    targetClass: ClassBundle;
    diff: SheetSyncDiffSummary;
  } | null>(null);
  const [pendingAllSheetsUpdate, setPendingAllSheetsUpdate] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    const coreSignature = JSON.stringify({
      id: activeClass.meta.id,
      name: activeClass.meta.name,
      phase: activeClass.meta.phase,
      schoolIdentity: activeClass.meta.schoolIdentity,
      classIdentity: activeClass.meta.classIdentity,
      gradingConfig: activeClass.meta.gradingConfig,
    });
    if (lastSyncedFormKeyRef.current !== coreSignature) {
      lastSyncedFormKeyRef.current = coreSignature;
      setForm(activeClass.meta);
    }
  }, [activeClass.meta]);

  useEffect(() => {
    setRecentSheet(null);
  }, [activeClass.meta.id]);

  const totalWeight =
    Number(form.gradingConfig.weightNH || 0) +
    Number(form.gradingConfig.weightASTS || 0) +
    Number(form.gradingConfig.weightASAS || 0);
  const isWeightValid = totalWeight === 100;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isWeightValid) {
      onNotify('error', `Total bobot harus 100% (saat ini ${totalWeight}%).`);
      return;
    }
    onUpdateClassMeta({
      ...form,
      reminders: activeClass.meta.reminders ?? form.reminders,
      updatedAt: new Date().toISOString(),
    });
    onNotify('success', 'Identitas kelas dan pengaturan bobot berhasil disimpan.');
  };

  const handleSubmitPasswordChange = async (e: React.FormEvent) => {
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
    } catch {
      // Toast handled by parent handler
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('error', 'Pilih file gambar PNG, JPG, atau WEBP untuk logo sekolah.');
      return;
    }
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      const nextMeta: ClassMetadata = {
        ...form,
        schoolIdentity: {
          ...form.schoolIdentity,
          schoolLogoDataUrl: dataUrl,
        },
        reminders: activeClass.meta.reminders ?? form.reminders,
        updatedAt: new Date().toISOString(),
      };
      setForm(nextMeta);
      onUpdateClassMeta(nextMeta);
      onNotify('success', 'Logo sekolah disimpan dan siap tampil pada Rapor & Slip ASTS.');
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memproses gambar logo sekolah.'
      );
    }
  };

  const handleRemoveLogo = () => {
    const nextMeta: ClassMetadata = {
      ...form,
      schoolIdentity: {
        ...form.schoolIdentity,
        schoolLogoDataUrl: undefined,
      },
      reminders: activeClass.meta.reminders ?? form.reminders,
      updatedAt: new Date().toISOString(),
    };
    setForm(nextMeta);
    onUpdateClassMeta(nextMeta);
    onNotify('info', 'Logo sekolah dihapus.');
  };

  const buildPayload = (): WorkspaceBackupPayload => ({
    version: 2,
    exportedAt: new Date().toISOString(),
    activeClassId: activeClass.meta.id,
    classes: isAdmin ? allClasses : [activeClass],
    raporTemplates,
  });

  const handleDownloadJson = () => {
    const payload = buildPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = activeClass.meta.name
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    a.download = isAdmin
      ? `NILAIBAIK_Backup_${new Date().toISOString().slice(0, 10)}.json`
      : `NILAIBAIK_Backup_${slug || 'Kelas'}_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('success', 'File backup JSON berhasil diunduh.');
  };

  const openScopedRestorePrompt = (
    payload: WorkspaceBackupPayload,
    sourceLabel: string
  ) => {
    const matchForActive = findMatchingClassInBackup(payload, activeClass);
    const defaultSourceId =
      matchForActive.matched?.meta.id ?? payload.classes[0]?.meta.id ?? '';
    const isSingleFile = payload.classes.length === 1;

    if (!isAdmin) {
      setPendingScopedRestore({
        payload,
        sourceLabel,
        scope: 'single',
        sourceClassId: defaultSourceId,
        targetClassId: activeClass.meta.id,
      });
      return;
    }

    const sourceClass =
      payload.classes.find((c) => c.meta.id === defaultSourceId) ?? payload.classes[0];
    const matchedTarget =
      allClasses.find((c) => c.meta.id === sourceClass?.meta.id) ??
      allClasses.find(
        (c) =>
          c.meta.name.trim().toLowerCase() ===
          (sourceClass?.meta.name || '').trim().toLowerCase()
      );

    setPendingScopedRestore({
      payload,
      sourceLabel,
      scope: isSingleFile ? 'single' : 'all',
      sourceClassId: sourceClass?.meta.id ?? '',
      targetClassId: matchedTarget?.meta.id ?? sourceClass?.meta.id ?? '',
    });
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackupPayload;
      if (!Array.isArray(parsed.classes) || parsed.classes.length === 0) {
        onNotify('error', 'Format file backup JSON tidak valid.');
        return;
      }
      openScopedRestorePrompt(parsed, `File Lokal: ${file.name}`);
    } catch {
      onNotify('error', 'Gagal membaca file JSON backup.');
    }
  };

  const handleConfirmDriveBackup = async () => {
    setIsDriveBusy(true);
    try {
      let token = getWorkspaceAccessToken();
      if (!token) {
        token = await onRequestGoogleSignIn();
      }
      if (!token) {
        onNotify('error', 'Login Google diperlukan untuk mencadangkan ke Drive.');
        return;
      }
      const slug = activeClass.meta.name
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const fileName = isAdmin
        ? `NILAIBAIK_Backup_${new Date().toISOString().slice(0, 10)}.json`
        : `NILAIBAIK_Backup_${slug || 'Kelas'}_${new Date().toISOString().slice(0, 10)}.json`;
      const uploaded = await backupJsonToGoogleDrive(token, buildPayload(), fileName, {
        kind: 'manual_backup_json',
        ...(isAdmin ? { classCount: String(allClasses.length) } : { classId: activeClass.meta.id }),
      });
      setDriveFiles((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
      setHasLoadedDriveList(true);
      onNotify('success', `Cadangan "${uploaded.name}" tersimpan di Google Drive.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal mencadangkan ke Google Drive.'
      );
    } finally {
      setIsDriveBusy(false);
      setShowDriveBackupConfirm(false);
    }
  };

  const handleFetchDriveBackups = async () => {
    setIsDriveBusy(true);
    try {
      let token = getWorkspaceAccessToken();
      if (!token) {
        token = await onRequestGoogleSignIn();
      }
      if (!token) return;
      const [jsonFiles, sheetFiles] = await Promise.all([
        listDriveBackups(token),
        listDriveSpreadsheets(token),
      ]);
      const combined = filterDriveFilesForRole([...sheetFiles, ...jsonFiles], {
        isAdmin,
        activeClassId: activeClass.meta.id,
      }).sort((a, b) => {
        const ta = a.modifiedTime ? Date.parse(a.modifiedTime) : 0;
        const tb = b.modifiedTime ? Date.parse(b.modifiedTime) : 0;
        return tb - ta;
      });
      setDriveFiles(combined);
      setHasLoadedDriveList(true);
      onNotify(
        'info',
        combined.length > 0
          ? `Ditemukan ${combined.length} file cadangan (Google Sheets & JSON) di Google Drive.`
          : 'Belum ada file cadangan NILAIBAIK di Google Drive.'
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat daftar file Google Drive.'
      );
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleConfirmDriveDelete = async () => {
    if (!pendingDriveDelete) return;
    setIsDriveBusy(true);
    try {
      let token = getWorkspaceAccessToken();
      if (!token) {
        token = await onRequestGoogleSignIn();
      }
      if (!token) return;
      await deleteDriveBackup(token, pendingDriveDelete.id);
      setDriveFiles((prev) => prev.filter((f) => f.id !== pendingDriveDelete.id));
      if (recentSheet?.spreadsheetId === pendingDriveDelete.id) {
        setRecentSheet(null);
      }
      onNotify('info', `File cadangan "${pendingDriveDelete.name}" dihapus dari Google Drive.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal menghapus file Google Drive.'
      );
    } finally {
      setIsDriveBusy(false);
      setPendingDriveDelete(null);
    }
  };

  const ensureToken = async (reasonMsg: string): Promise<string | null> => {
    let token = getWorkspaceAccessToken();
    if (!token) {
      token = await onRequestGoogleSignIn();
    }
    if (!token) {
      onNotify('error', reasonMsg);
      return null;
    }
    return token;
  };

  const handleConfirmCreateGoogleSheet = async () => {
    setIsSheetBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google diperlukan untuk membuat backup Google Sheets di Drive.'
      );
      if (!token) return;
      const result = await createFullDatabaseGoogleSheet(token, activeClass);
      setRecentSheet({ ...result, isAllClasses: false });
      setDriveFiles((prev) => [
        {
          id: result.spreadsheetId,
          name: result.title,
          webViewLink: result.spreadsheetUrl,
          modifiedTime: new Date().toISOString(),
          mimeType: 'application/vnd.google-apps.spreadsheet',
          appProperties: {
            app: 'nilaibaik',
            classId: activeClass.meta.id,
            kind: 'database_crud',
          },
        },
        ...prev.filter((s) => s.id !== result.spreadsheetId),
      ]);
      setHasLoadedDriveList(true);
      onNotify(
        'success',
        `Backup Google Sheets "${result.title}" berhasil dibuat (${3 + activeClass.subjects.length} sheet).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal membuat backup Google Sheets.'
      );
    } finally {
      setIsSheetBusy(false);
      setShowCreateSheetConfirm(false);
    }
  };

  const handleConfirmCreateAllClassesGoogleSheet = async () => {
    setIsSheetBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google Admin diperlukan untuk mencadangkan seluruh database ke Google Sheets.'
      );
      if (!token) return;
      const result = await createAllClassesGoogleSheet(
        token,
        allClasses,
        activeClass.meta.id,
        raporTemplates,
        { teacherAccounts, globalSchoolIdentity }
      );
      const sheetEntry: DriveFileInfo = {
        id: result.spreadsheetId,
        name: result.title,
        webViewLink: result.spreadsheetUrl,
        modifiedTime: new Date().toISOString(),
        mimeType: 'application/vnd.google-apps.spreadsheet',
        appProperties: {
          app: 'nilaibaik',
          kind: 'all_classes_database',
          classCount: String(allClasses.length),
        },
      };
      setRecentSheet({ ...result, isAllClasses: true });
      setDriveFiles((prev) => [
        sheetEntry,
        ...prev.filter((f) => f.id !== result.spreadsheetId),
      ]);
      setHasLoadedDriveList(true);
      onNotify(
        'success',
        `Database lengkap (${allClasses.length} rombel) tersimpan dalam format Google Sheets di Google Drive.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal membuat Google Sheets database lengkap.'
      );
    } finally {
      setIsSheetBusy(false);
      setShowCreateAllSheetsConfirm(false);
    }
  };

  const handlePreviewRestoreAllFromSheet = async (
    spreadsheetId: string,
    fallbackTitle: string
  ) => {
    setIsSheetBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google diperlukan untuk membaca Google Sheets.'
      );
      if (!token) return;
      const { title, payload } = await readAndRestoreAllClassesGoogleSheet(
        token,
        spreadsheetId,
        raporTemplates
      );
      if (!payload.classes || payload.classes.length === 0) {
        onNotify(
          'error',
          `File "${title || fallbackTitle}" belum memuat tab database multi-kelas.`
        );
        return;
      }
      openScopedRestorePrompt(payload, `Google Sheets: ${title || fallbackTitle}`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : 'Gagal membaca database Google Sheets dari Drive.'
      );
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handlePreviewPullFromSheet = async (
    spreadsheetId: string,
    fallbackTitle: string,
    targetClassOverride?: ClassBundle
  ) => {
    const targetClass = targetClassOverride ?? activeClass;
    setIsSheetBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google diperlukan untuk membaca perubahan dari Google Sheets.'
      );
      if (!token) return;
      const { title, diff } = await readAndParseGoogleSheet(
        token,
        spreadsheetId,
        targetClass
      );
      if (!hasSheetSyncChanges(diff) && diff.warnings.length === 0) {
        onNotify(
          'info',
          `Data "${targetClass.meta.name}" di "${title || fallbackTitle}" sudah sama persis dengan aplikasi.`
        );
        return;
      }
      setPendingSheetPull({
        spreadsheetId,
        title: title || fallbackTitle,
        targetClass,
        diff,
      });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal membaca Google Sheets.'
      );
    } finally {
      setIsSheetBusy(false);
    }
  };

  const handlePreviewDriveFileRestore = async (file: DriveFileInfo) => {
    const info = classifyDriveBackupFile(file, allClasses);
    if (info.kind === 'all_classes_sheet') {
      await handlePreviewRestoreAllFromSheet(file.id, file.name);
      return;
    }
    if (info.kind === 'single_class_sheet') {
      const targetClass = isAdmin
        ? allClasses.find((c) => c.meta.id === info.matchedClassId) ?? activeClass
        : activeClass;
      await handlePreviewPullFromSheet(file.id, file.name, targetClass);
      return;
    }
    setIsDriveBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google diperlukan untuk mengunduh file cadangan Drive.'
      );
      if (!token) return;
      const payload = await downloadDriveBackup(token, file.id);
      if (!Array.isArray(payload.classes) || payload.classes.length === 0) {
        onNotify('error', 'File cadangan Google Drive tidak valid.');
        return;
      }
      openScopedRestorePrompt(payload, `Google Drive JSON: ${file.name}`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal membaca file dari Google Drive.'
      );
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleConfirmApplySheetPull = () => {
    if (!pendingSheetPull) return;
    if (pendingSheetPull.targetClass.meta.id === activeClass.meta.id) {
      onApplyClassBundle(pendingSheetPull.diff.updatedBundle);
    } else {
      const singlePayload = buildSingleClassBackupPayload(
        pendingSheetPull.diff.updatedBundle
      );
      onRestoreBackup(singlePayload, {
        targetClassId: pendingSheetPull.targetClass.meta.id,
        mode: 'replace',
      });
    }
    const summary = formatSheetSyncSummary(pendingSheetPull.diff);
    onNotify(
      'success',
      `Sinkronisasi "${pendingSheetPull.targetClass.meta.name}" dari "${pendingSheetPull.title}" diterapkan: ${summary}.`
    );
    setPendingSheetPull(null);
  };

  const handleConfirmUpdateGoogleSheet = async () => {
    if (!pendingSheetUpdate) return;
    setIsSheetBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google diperlukan untuk memperbarui Google Sheets.'
      );
      if (!token) return;
      const updated = await updateFullDatabaseGoogleSheet(
        token,
        pendingSheetUpdate.id,
        activeClass
      );
      setRecentSheet(updated);
      setDriveFiles((prev) =>
        prev.map((item) =>
          item.id === updated.spreadsheetId
            ? {
                ...item,
                name: updated.title,
                webViewLink: updated.spreadsheetUrl,
                modifiedTime: new Date().toISOString(),
              }
            : item
        )
      );
      onNotify('success', `Google Sheets "${updated.title}" berhasil diperbarui.`);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui Google Sheets.'
      );
    } finally {
      setIsSheetBusy(false);
      setPendingSheetUpdate(null);
    }
  };

  const handleConfirmUpdateAllClassesGoogleSheet = async () => {
    if (!pendingAllSheetsUpdate || !isAdmin) return;
    setIsSheetBusy(true);
    try {
      const token = await ensureToken(
        'Masuk dengan akun Google Admin diperlukan untuk memperbarui Google Sheets multi-kelas.'
      );
      if (!token) return;
      const updated = await updateAllClassesGoogleSheet(
        token,
        pendingAllSheetsUpdate.id,
        allClasses,
        activeClass.meta.id,
        raporTemplates,
        { teacherAccounts, globalSchoolIdentity }
      );
      setRecentSheet({ ...updated, isAllClasses: true });
      setDriveFiles((prev) =>
        prev.map((item) =>
          item.id === updated.spreadsheetId
            ? {
                ...item,
                name: updated.title,
                webViewLink: updated.spreadsheetUrl,
                modifiedTime: new Date().toISOString(),
              }
            : item
        )
      );
      onNotify(
        'success',
        `Google Sheets multi-kelas "${updated.title}" (${allClasses.length} rombel) berhasil diperbarui.`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui Google Sheets multi-kelas.'
      );
    } finally {
      setIsSheetBusy(false);
      setPendingAllSheetsUpdate(null);
    }
  };

  const showDatabase = sectionFilter === 'all' || sectionFilter === 'database';
  const showIdentity = sectionFilter === 'all' || sectionFilter === 'identity';
  const showWorkspace = sectionFilter === 'all' || sectionFilter === 'workspace';

  return (
    <div className="space-y-6">
      {/* Top Section Filter Bar */}
      <div className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-2 shadow-xs overflow-x-auto">
        <div className="flex flex-wrap items-center gap-1.5 min-w-max">
          {(
            [
              { id: 'all', label: 'Semua Pengaturan' },
              { id: 'database', label: 'Database, Backup & Restore' },
              { id: 'identity', label: 'Identitas, Bobot & Kalender' },
              { id: 'workspace', label: 'Tampilan, Alat & Keamanan' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                sectionFilter === tab.id
                  ? 'bg-[#0F172A] dark:bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* HUB 1: DATABASE, BACKUP & RESTORE (UNIFIED) */}
      {showDatabase && (
        <div className="space-y-6">
          {!isCloudSyncEnabled && (
            <SupabaseConnectionCard
              centralSyncStatus={centralSyncStatus}
              centralRevision={centralRevision}
              centralSyncError={centralSyncError}
              classCount={allClasses.length}
              isAdmin={isAdmin}
              onMigrateLocalToSupabase={onMigrateLocalToSupabase}
              onReloadCentralDatabase={onReloadCentralDatabase}
              onNotify={onNotify}
            />
          )}

          {/* 1. Centralized Database, Main Drive Database & Google Drive Connection */}
          <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {isCloudSyncEnabled
                      ? `Database Cloud & Koneksi Google Drive (${isAdmin ? 'Admin' : 'Guru'})`
                      : getSupabaseConfigInfo().isConfigured
                      ? `Sinkronisasi Supabase & Google Drive (${isAdmin ? 'Admin' : 'Guru Kelas'})`
                      : `Database Terpusat & Database Utama Google Drive (${isAdmin ? 'Admin' : 'Guru Kelas'})`}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl leading-relaxed">
                    {isCloudSyncEnabled
                      ? `Seluruh data kelas (${allClasses.length} rombel) & template rapor tersimpan otomatis di Database Cloud Firestore dan IndexedDB lokal. Hubungkan akun Google secara terpisah untuk fitur cadangan Google Drive & Google Sheets.`
                      : `Setiap kali aplikasi dibuka, data otomatis dimuat ulang dari database utama Supabase per kelas. Penyimpanan dari beberapa perangkat dan cadangan Google Drive digabungkan cerdas per kelas agar tidak saling menimpa.`}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onReloadCentralDatabase && (
                  <button
                    type="button"
                    disabled={centralSyncStatus === 'loading' || centralSyncStatus === 'syncing'}
                    onClick={() => {
                      void onReloadCentralDatabase();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-xs font-semibold text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        centralSyncStatus === 'loading' || centralSyncStatus === 'syncing'
                          ? 'animate-spin'
                          : ''
                      }`}
                    />
                    Muat Ulang Database Utama
                  </button>
                )}

                {hasWorkspaceToken ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      Drive Terhubung ({workspaceEmail || 'Google'})
                    </span>
                    {onDisconnectGoogleWorkspace && (
                      <button
                        type="button"
                        onClick={onDisconnectGoogleWorkspace}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 whitespace-nowrap shrink-0"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        Putuskan Google
                      </button>
                    )}
                  </>
                ) : (
                  <GoogleSignInButton
                    onClick={onRequestGoogleSignIn}
                    label="Hubung Google (Drive & Sheets)"
                    title="Hubungkan akun Google untuk fitur backup Google Drive & Google Sheets"
                  />
                )}

                {isCloudSyncEnabled && user && onManualCloudSync && (
                  <button
                    type="button"
                    disabled={cloudSyncStatus === 'syncing'}
                    onClick={() => {
                      void onManualCloudSync();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        cloudSyncStatus === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    {cloudSyncStatus === 'syncing' ? 'Menyinkronkan...' : 'Sinkronkan Cloud'}
                  </button>
                )}
              </div>
            </div>

            {!hasWorkspaceToken && (
              <GoogleOAuthOriginNotice onNotify={onNotify} />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400 font-medium">
                  {isCloudSyncEnabled
                    ? 'Database Cloud & Penyimpanan Lokal'
                    : getSupabaseConfigInfo().isConfigured
                    ? 'Status Database Utama Supabase (Per Kelas)'
                    : 'Status Database Terpusat (Gabung Cerdas Per Kelas)'}
                </div>
                <div className="font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {isCloudSyncEnabled && user
                    ? cloudSyncStatus === 'syncing'
                      ? `Menyinkronkan ${allClasses.length} rombel ke Cloud...`
                      : cloudSyncStatus === 'error'
                      ? `Cloud tertunda · IndexedDB aktif (${allClasses.length} rombel)`
                      : `Cloud & IndexedDB Tersinkron (${allClasses.length} rombel)`
                    : centralSyncStatus === 'offline'
                    ? `Mode Offline Lokal · menunggu koneksi (${allClasses.length} rombel)`
                    : centralSyncStatus === 'error'
                    ? `Periksa koneksi / tabel Supabase (${allClasses.length} rombel)`
                    : centralSyncStatus === 'syncing'
                    ? `Menyinkronkan ke Supabase (Revisi #${centralRevision})...`
                    : getSupabaseConfigInfo().isConfigured
                    ? `Tersinkron ke Supabase (Revisi #${centralRevision} · ${allClasses.length} rombel)`
                    : `Tersinkron Lokal (Revisi #${centralRevision} · ${allClasses.length} rombel)`}
                </div>
                {centralUpdatedAt && centralRevision > 0 && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    Pembaruan: {new Date(centralUpdatedAt).toLocaleString('id-ID')}
                  </div>
                )}
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400 font-medium">
                  Tautan Database Utama di Google Drive
                </div>
                <div className="font-bold text-slate-900 dark:text-slate-100 mt-1 truncate">
                  {mainDriveSource
                    ? `${mainDriveSource.fileName}`
                    : hasWorkspaceToken
                    ? workspaceEmail || 'Belum ada file Drive ditetapkan sebagai Database Utama'
                    : 'Belum terhubung (hubungkan Drive lalu pilih file Database Utama di bawah)'}
                </div>
                {mainDriveSource?.lastSyncedAt && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    Sinkron Drive: {new Date(mainDriveSource.lastSyncedAt).toLocaleString('id-ID')}
                  </div>
                )}
              </div>
            </div>

            {mainDriveSource && (
              <div className="rounded-xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200 truncate">
                    Database Utama Drive Aktif: {mainDriveSource.fileName}
                  </div>
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                    Saat Google Drive terhubung, pembaruan dari file ini digabungkan per kelas ke database terpusat tanpa menimpa kelas lain.
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onPullMainDriveDatabase && (
                    <button
                      type="button"
                      disabled={isMainDriveBusy}
                      onClick={() => setShowPullMainDriveConfirm(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 dark:bg-blue-600 text-white font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                    >
                      <ArrowDownToLine className="w-3.5 h-3.5" />
                      Muat &amp; Gabung dari Drive
                    </button>
                  )}
                  {isAdmin && onPushMainDriveDatabase && (
                    <button
                      type="button"
                      disabled={isMainDriveBusy}
                      onClick={() => setShowPushMainDriveConfirm(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/40 disabled:opacity-50 whitespace-nowrap"
                    >
                      <ArrowUpFromLine className="w-3.5 h-3.5" />
                      Kirim Database ke Drive
                    </button>
                  )}
                  {isAdmin && onSetMainDriveSource && (
                    <button
                      type="button"
                      disabled={isMainDriveBusy}
                      onClick={() => {
                        void onSetMainDriveSource(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 font-semibold hover:text-red-600 dark:hover:text-red-400 whitespace-nowrap"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      Lepas
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 2. Per-Class Isolated Backup & Restore List */}
          <ClassBackupRestoreList
            classes={isAdmin ? allClasses : [activeClass]}
            activeClassId={activeClass.meta.id}
            raporTemplates={raporTemplates}
            isAdmin={isAdmin}
            workspaceEmail={workspaceEmail}
            onRestoreBackup={onRestoreBackup}
            onRequestGoogleSignIn={onRequestGoogleSignIn}
            onNotify={onNotify}
          />

          {/* 3. 5-Minute Automatic + Manual Google Drive Backup */}
          <AutoDriveBackupCard
            autoBackup={autoBackup}
            isAdmin={isAdmin}
            classLabel={activeClass.meta.name}
            classCount={isAdmin ? allClasses.length : 1}
            hasWorkspaceToken={hasWorkspaceToken}
            workspaceEmail={workspaceEmail}
            onRequestGoogleSignIn={onRequestGoogleSignIn}
          />

          {/* 4. Unified Full Archive & Google Drive Explorer (JSON & Google Sheets) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {isAdmin
                    ? 'Arsip & Pemulihan Lengkap (Semua Kelas)'
                    : `Arsip & Ekspor Kelas ${activeClass.meta.name}`}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  {isAdmin
                    ? `Unduh atau pulihkan seluruh ${allClasses.length} rombel dalam format JSON atau Google Sheets. Saat memulihkan file multi-kelas, Anda dapat memilih semua kelas atau 1 kelas tertentu saja.`
                    : `Simpan cadangan file JSON atau Google Sheets khusus kelas ${activeClass.meta.name} tanpa memengaruhi kelas lain.`}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  {isAdmin ? 'Unduh JSON Semua Kelas' : 'Unduh Backup JSON'}
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0F172A] dark:bg-slate-700 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-slate-600 whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Pulihkan File JSON
                </button>

                {isAdmin ? (
                  <button
                    type="button"
                    disabled={isSheetBusy || isDriveBusy}
                    onClick={() => setShowCreateAllSheetsConfirm(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Backup Semua ke Sheets
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSheetBusy || isDriveBusy}
                    onClick={() => setShowCreateSheetConfirm(true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Backup Sheets (CRUD)
                  </button>
                )}

                <button
                  type="button"
                  disabled={isDriveBusy || isSheetBusy}
                  onClick={() => setShowDriveBackupConfirm(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                >
                  <CloudUpload className="w-4 h-4" />
                  {isAdmin ? 'Cadangkan JSON ke Drive' : 'Simpan JSON ke Drive'}
                </button>
              </div>

              {recentSheet && (
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-3.5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-emerald-950 dark:text-emerald-200 block truncate">
                      Sheets aktif: {recentSheet.title}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={recentSheet.spreadsheetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-emerald-800 dark:text-emerald-300 hover:underline whitespace-nowrap"
                    >
                      Buka <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    {recentSheet.isAllClasses ? (
                      <>
                        <button
                          type="button"
                          disabled={isSheetBusy}
                          onClick={() =>
                            void handlePreviewRestoreAllFromSheet(
                              recentSheet.spreadsheetId,
                              recentSheet.title
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          <ArrowDownToLine className="w-3 h-3" />
                          Pulihkan
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            disabled={isSheetBusy}
                            onClick={() =>
                              setPendingAllSheetsUpdate({
                                id: recentSheet.spreadsheetId,
                                name: recentSheet.title,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                          >
                            <ArrowUpFromLine className="w-3 h-3" />
                            Update
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isSheetBusy}
                          onClick={() =>
                            void handlePreviewPullFromSheet(
                              recentSheet.spreadsheetId,
                              recentSheet.title
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          <ArrowDownToLine className="w-3 h-3" />
                          Tarik Edit
                        </button>
                        <button
                          type="button"
                          disabled={isSheetBusy}
                          onClick={() =>
                            setPendingSheetUpdate({
                              id: recentSheet.spreadsheetId,
                              name: recentSheet.title,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-semibold hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          <ArrowUpFromLine className="w-3 h-3" />
                          Update
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>

            <section className="lg:col-span-7 bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Daftar Cadangan di Google Drive ({driveFiles.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {isAdmin
                      ? 'Seluruh file Google Sheets & JSON NILAIBAIK tersimpan di Google Drive Anda.'
                      : `File Google Sheets & JSON khusus kelas ${activeClass.meta.name}.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 p-0.5 text-xs">
                    {(
                      [
                        { id: 'all', label: 'Semua' },
                        { id: 'sheets', label: 'Sheets' },
                        { id: 'json', label: 'JSON' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDriveFilter(opt.id)}
                        className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                          driveFilter === opt.id
                            ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={isDriveBusy || isSheetBusy}
                    onClick={handleFetchDriveBackups}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isDriveBusy ? 'animate-spin' : ''}`} />
                    Lihat File Drive
                  </button>
                </div>
              </div>

              {(() => {
                const roleScoped = filterDriveFilesForRole(driveFiles, {
                  isAdmin,
                  activeClassId: activeClass.meta.id,
                });
                const visibleFiles = roleScoped.filter((f) => {
                  const isSheet =
                    f.mimeType === 'application/vnd.google-apps.spreadsheet';
                  if (driveFilter === 'sheets') return isSheet;
                  if (driveFilter === 'json') return !isSheet;
                  return true;
                });
                if (visibleFiles.length === 0) {
                  return (
                    <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800 px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      {hasLoadedDriveList
                        ? 'Tidak ada file cadangan yang cocok di Google Drive untuk tampilan ini.'
                        : 'Klik "Lihat File Drive" untuk memuat seluruh cadangan Google Sheets & JSON dari Google Drive.'}
                    </div>
                  );
                }
                return (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
                    {visibleFiles.map((f) => {
                      const info = classifyDriveBackupFile(f, allClasses);
                      const isSpreadsheet =
                        f.mimeType === 'application/vnd.google-apps.spreadsheet';
                      const isAllClassesSheet = info.kind === 'all_classes_sheet';
                      const isLinkedToAuto = autoBackup.linkedSheetId === f.id;
                      const canLinkAuto = isAdmin
                        ? isAllClassesSheet
                        : !isAllClassesSheet;
                      const canUpdateActiveClassSheet =
                        isSpreadsheet &&
                        !isAllClassesSheet &&
                        (!info.matchedClassId ||
                          info.matchedClassId === activeClass.meta.id);
                      return (
                        <div
                          key={f.id}
                          className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/60 dark:hover:bg-slate-800/30"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {isSpreadsheet ? (
                                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              ) : (
                                <HardDrive className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                              )}
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {f.name}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 pl-5">
                              {info.kind === 'all_classes_sheet'
                                ? 'Google Sheets Semua Kelas'
                                : info.kind === 'single_class_sheet'
                                ? `Google Sheets 1 Kelas${info.matchedClassName ? ` (${info.matchedClassName})` : ''}`
                                : info.kind === 'all_classes_json'
                                ? 'JSON Multi-Kelas'
                                : `JSON 1 Kelas${info.matchedClassName ? ` (${info.matchedClassName})` : ''}`}
                              {f.appProperties?.autoScope ? ' · Auto-Backup' : ''}
                              {isLinkedToAuto ? ' · Tertaut 5 Menit' : ''}
                              {f.modifiedTime
                                ? ` · ${new Date(f.modifiedTime).toLocaleString('id-ID')}`
                                : ''}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-5 sm:pl-0">
                            {f.webViewLink && (
                              <a
                                href={f.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Buka ${f.name} di Drive`}
                                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {isAllClassesSheet && isAdmin && (
                              <button
                                type="button"
                                disabled={isSheetBusy || isDriveBusy}
                                onClick={() =>
                                  setPendingAllSheetsUpdate({ id: f.id, name: f.name })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <ArrowUpFromLine className="w-3 h-3" />
                                Update
                              </button>
                            )}
                            {canUpdateActiveClassSheet && (
                              <button
                                type="button"
                                disabled={isSheetBusy || isDriveBusy}
                                onClick={() =>
                                  setPendingSheetUpdate({ id: f.id, name: f.name })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                <ArrowUpFromLine className="w-3 h-3" />
                                Update
                              </button>
                            )}
                            {isSpreadsheet && canLinkAuto && (
                              <button
                                type="button"
                                onClick={() =>
                                  autoBackup.setLinkedSheet(
                                    isLinkedToAuto ? null : { id: f.id, title: f.name }
                                  )
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 ${
                                  isLinkedToAuto
                                    ? 'border-blue-300 dark:border-blue-700 bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                }`}
                              >
                                {isLinkedToAuto ? 'Lepas 5m' : 'Tautkan 5m'}
                              </button>
                            )}
                            {isAdmin &&
                              onSetMainDriveSource &&
                              (!isSpreadsheet || isAllClassesSheet) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onSetMainDriveSource(
                                      mainDriveSource?.fileId === f.id
                                        ? null
                                        : {
                                            fileId: f.id,
                                            fileName: f.name,
                                            kind: isSpreadsheet
                                              ? 'all_classes_sheet'
                                              : 'all_classes_json',
                                            webViewLink: f.webViewLink,
                                            lastModifiedTime: f.modifiedTime,
                                            lastSyncedAt: new Date().toISOString(),
                                          }
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg border font-semibold whitespace-nowrap shrink-0 ${
                                    mainDriveSource?.fileId === f.id
                                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  {mainDriveSource?.fileId === f.id
                                    ? 'DB Utama'
                                    : 'Set DB Utama'}
                                </button>
                              )}
                            <button
                              type="button"
                              disabled={isSheetBusy || isDriveBusy}
                              onClick={() => void handlePreviewDriveFileRestore(f)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                              Pulihkan
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDriveDelete(f)}
                              aria-label={`Hapus ${f.name} dari Drive`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          </div>
        </div>
      )}

      {/* HUB 2: IDENTITY, GRADING CONFIG, CALENDAR & CLASS LIFECYCLE */}
      {showIdentity && (
      <>
      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* School Identity */}
          <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800">
              Identitas Sekolah
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="school-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Sekolah
                </label>
                <input
                  id="school-name"
                  type="text"
                  required
                  value={form.schoolIdentity.schoolName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: {
                        ...form.schoolIdentity,
                        schoolName: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="school-npsn" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  NPSN
                </label>
                <input
                  id="school-npsn"
                  type="text"
                  value={form.schoolIdentity.npsn}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: { ...form.schoolIdentity, npsn: e.target.value },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="school-year" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Tahun Pelajaran
                </label>
                <input
                  id="school-year"
                  type="text"
                  value={form.schoolIdentity.academicYear}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: {
                        ...form.schoolIdentity,
                        academicYear: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="school-address" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Alamat Sekolah
                </label>
                <input
                  id="school-address"
                  type="text"
                  value={form.schoolIdentity.address}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: {
                        ...form.schoolIdentity,
                        address: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label htmlFor="school-semester" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Semester
                </label>
                <select
                  id="school-semester"
                  value={form.schoolIdentity.semester}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: {
                        ...form.schoolIdentity,
                        semester: e.target.value as Semester,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="1">Semester 1 (Ganjil)</option>
                  <option value="2">Semester 2 (Genap)</option>
                </select>
              </div>

              <div>
                <label htmlFor="principal-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kepala Sekolah
                </label>
                <input
                  id="principal-name"
                  type="text"
                  value={form.schoolIdentity.principalName}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: {
                        ...form.schoolIdentity,
                        principalName: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="principal-nip" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  NIP Kepala Sekolah
                </label>
                <input
                  id="principal-nip"
                  type="text"
                  value={form.schoolIdentity.principalNip}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      schoolIdentity: {
                        ...form.schoolIdentity,
                        principalNip: e.target.value,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="sm:col-span-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Logo Sekolah (Rapor &amp; Slip ASTS)
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-14 h-14 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
                    {form.schoolIdentity.schoolLogoDataUrl ? (
                      <img
                        src={form.schoolIdentity.schoolLogoDataUrl}
                        alt="Logo Sekolah"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <ImagePlus className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                      {form.schoolIdentity.schoolLogoDataUrl ? 'Ganti Logo' : 'Unggah Logo'}
                    </button>
                    {form.schoolIdentity.schoolLogoDataUrl && (
                      <button
                        type="button"
                        onClick={handleRemoveLogo}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-semibold hover:bg-red-100 dark:hover:bg-red-900/50 whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus Logo
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Class Identity & Weights */}
          <div className="space-y-6">
            <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800">
                Identitas Kelas & Pendidik
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="class-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Rombel / Kelas
                  </label>
                  <input
                    id="class-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="class-phase" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fase Kurikulum Merdeka
                  </label>
                  <select
                    id="class-phase"
                    value={form.phase}
                    onChange={(e) =>
                      setForm({ ...form, phase: e.target.value as ClassMetadata['phase'] })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="Fase A">Fase A (Kelas 1–2)</option>
                    <option value="Fase B">Fase B (Kelas 3–4)</option>
                    <option value="Fase C">Fase C (Kelas 5–6)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="teacher-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Wali Kelas
                  </label>
                  <input
                    id="teacher-name"
                    type="text"
                    value={form.classIdentity.teacherName}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        classIdentity: {
                          ...form.classIdentity,
                          teacherName: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="teacher-nip" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    NIP Wali Kelas
                  </label>
                  <input
                    id="teacher-nip"
                    type="text"
                    value={form.classIdentity.teacherNip}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        classIdentity: {
                          ...form.classIdentity,
                          teacherNip: e.target.value,
                        },
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </section>

            {/* Grading Config */}
            <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Bobot Penilaian & Pembulatan
                </h2>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    isWeightValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  Total: {totalWeight}%
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="weight-nh" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bobot NH (%)
                  </label>
                  <input
                    id="weight-nh"
                    type="number"
                    min={0}
                    max={100}
                    value={form.gradingConfig.weightNH}
                    onChange={(e) => {
                      const parsed = parseInt(e.target.value || '0', 10);
                      setForm({
                        ...form,
                        gradingConfig: {
                          ...form.gradingConfig,
                          weightNH: Number.isFinite(parsed)
                            ? Math.max(0, Math.min(100, parsed))
                            : 0,
                        },
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="weight-asts" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bobot ASTS (%)
                  </label>
                  <input
                    id="weight-asts"
                    type="number"
                    min={0}
                    max={100}
                    value={form.gradingConfig.weightASTS}
                    onChange={(e) => {
                      const parsed = parseInt(e.target.value || '0', 10);
                      setForm({
                        ...form,
                        gradingConfig: {
                          ...form.gradingConfig,
                          weightASTS: Number.isFinite(parsed)
                            ? Math.max(0, Math.min(100, parsed))
                            : 0,
                        },
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="weight-asas" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bobot ASAS (%)
                  </label>
                  <input
                    id="weight-asas"
                    type="number"
                    min={0}
                    max={100}
                    value={form.gradingConfig.weightASAS}
                    onChange={(e) => {
                      const parsed = parseInt(e.target.value || '0', 10);
                      setForm({
                        ...form,
                        gradingConfig: {
                          ...form.gradingConfig,
                          weightASAS: Number.isFinite(parsed)
                            ? Math.max(0, Math.min(100, parsed))
                            : 0,
                        },
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rounding-mode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Mode Pembulatan Nilai Akhir
                </label>
                <select
                  id="rounding-mode"
                  value={form.gradingConfig.roundingMode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      gradingConfig: {
                        ...form.gradingConfig,
                        roundingMode: e.target.value as RoundingMode,
                      },
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="integer">Bilangan Bulat (Standar e-Rapor, contoh: 84)</option>
                  <option value="decimal2">2 Angka Desimal (contoh: 84.25)</option>
                </select>
              </div>
            </section>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={!isWeightValid}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-sm font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            Simpan Identitas & Bobot Nilai
          </button>
        </div>
      </form>

      {/* Academic Calendar & Teacher Reminders */}
      <AcademicCalendarCard
        meta={activeClass.meta}
        onChangeReminders={(reminders) =>
          onUpdateClassMeta({
            ...activeClass.meta,
            reminders,
            updatedAt: new Date().toISOString(),
          })
        }
        onNotify={onNotify}
      />

      {/* Active Class Lifecycle: Clone, Clear, Delete (Admin Only) */}
      {isAdmin && (
      <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Pengelolaan &amp; Kenaikan Rombel ({activeClass.meta.name})
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Salin struktur siswa &amp; mapel ke semester atau tingkat kelas baru, kosongkan rombel, atau hapus rombel ini.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRequestCloneClass}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 text-xs sm:text-sm font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap shrink-0"
          >
            <CopyPlus className="w-4 h-4" />
            Naik Kelas / Salin Rombel
          </button>
          <button
            type="button"
            onClick={onRequestClearClass}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-300 dark:border-red-800/80 bg-white dark:bg-slate-900 text-red-700 dark:text-red-400 text-xs sm:text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-950/50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-4 h-4" />
            Kosongkan Kelas
          </button>
          {allClasses.length > 0 && (
            <button
              type="button"
              onClick={onRequestDeleteClass}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-white text-xs sm:text-sm font-semibold hover:bg-red-700 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Hapus Kelas
            </button>
          )}
          {onResetFullDatabase && (
            <button
              type="button"
              onClick={() => setShowResetDbConfirm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-400 dark:border-red-700 bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 text-xs sm:text-sm font-semibold hover:bg-red-100 dark:hover:bg-red-900/60 whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" />
              Kosongkan Database
            </button>
          )}
        </div>
      </section>
      )}
      </>
      )}

      {/* HUB 3: APPEARANCE, WORKSPACE TOOLS & ACCOUNT SECURITY */}
      {showWorkspace && (
        <div className="space-y-6">
          {/* Appearance & Theme Selection */}
          <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Tampilan &amp; Tema Aplikasi
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pilih tema terang (bawaan) atau tema gelap yang dirancang nyaman di mata untuk bekerja lebih lama. Lembar cetak rapor A4 tetap putih standar kertas resmi.
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                Aktif: {theme === 'dark' ? 'Tema Gelap' : 'Tema Terang'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  onSetTheme('light');
                  onNotify('info', 'Tema Terang diaktifkan.');
                }}
                aria-pressed={theme === 'light'}
                className={`text-left rounded-2xl border p-4 transition-all flex items-start gap-3.5 ${
                  theme === 'light'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 ring-2 ring-blue-600/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-amber-100/90 text-amber-700 flex items-center justify-center shrink-0">
                  <Sun className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Tema Terang (Bawaan)
                    </span>
                    {theme === 'light' && (
                      <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Latar cerah bersih dengan kontras tinggi, ideal untuk ruang kelas terang atau proyektor.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSetTheme('dark');
                  onNotify('info', 'Tema Gelap diaktifkan.');
                }}
                aria-pressed={theme === 'dark'}
                className={`text-left rounded-2xl border p-4 transition-all flex items-start gap-3.5 ${
                  theme === 'dark'
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/25'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-800 text-blue-300 flex items-center justify-center shrink-0">
                  <Moon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      Tema Gelap (Nyaman di Mata)
                    </span>
                    {theme === 'dark' && (
                      <CheckCircle2 className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                    Permukaan navy slate lembut dan teks kontras seimbang untuk mengurangi silau mata saat koreksi malam hari.
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Workspace Show/Hide Designer */}
          {onChangeLayoutConfig && (
            <WorkspaceDesignerCard
              layoutConfig={layoutConfig}
              onChangeLayoutConfig={onChangeLayoutConfig}
              onNotify={onNotify}
            />
          )}

          {/* Account Security & Change Password (Teacher & Admin) */}
          {onChangePassword && (
            <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Keamanan Akun &amp; Kata Sandi
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Perbarui kata sandi masuk Anda secara berkala. Akun aktif:{' '}
                      <strong className="font-mono text-slate-800 dark:text-slate-200">
                        @{username || (isAdmin ? 'admin' : 'guru')}
                      </strong>{' '}
                      ({isAdmin ? 'Administrator' : 'Guru'}).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswordFields((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  {showPasswordFields ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Sembunyikan Sandi
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Tampilkan Sandi
                    </>
                  )}
                </button>
              </div>

              <form
                onSubmit={handleSubmitPasswordChange}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end"
              >
                <div>
                  <label
                    htmlFor="settings-current-pw"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Kata Sandi Saat Ini
                  </label>
                  <input
                    id="settings-current-pw"
                    type={showPasswordFields ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    disabled={isSavingPassword}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Sandi sekarang"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-new-pw"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Kata Sandi Baru (Min. 6)
                  </label>
                  <input
                    id="settings-new-pw"
                    type={showPasswordFields ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    disabled={isSavingPassword}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Sandi baru"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="settings-confirm-pw"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Ulangi Kata Sandi Baru
                  </label>
                  <input
                    id="settings-confirm-pw"
                    type={showPasswordFields ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    disabled={isSavingPassword}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Konfirmasi sandi"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingPassword}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs sm:text-sm font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  {isSavingPassword ? 'Menyimpan...' : 'Perbarui Kata Sandi'}
                </button>
              </form>
            </section>
          )}
        </div>
      )}

      {/* Smart Scoped JSON / Multi-Class Restore Modal */}
      {pendingScopedRestore && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                {isAdmin
                  ? 'Pulihkan Cadangan Database?'
                  : `Pulihkan Data Kelas "${activeClass.meta.name}"?`}
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Sumber:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {pendingScopedRestore.sourceLabel}
                </strong>{' '}
                (memuat {pendingScopedRestore.payload.classes.length} kelas).
              </p>
            </div>

            {isAdmin && pendingScopedRestore.payload.classes.length > 1 ? (
              <div className="space-y-3 rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200 dark:border-slate-700 p-4 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="settings-restore-scope"
                    checked={pendingScopedRestore.scope === 'all'}
                    onChange={() =>
                      setPendingScopedRestore((prev) =>
                        prev ? { ...prev, scope: 'all' } : prev
                      )
                    }
                    className="mt-0.5 text-blue-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Pulihkan semua {pendingScopedRestore.payload.classes.length} kelas dalam file
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Kelas lain di luar file ini tetap dipertahankan.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="radio"
                    name="settings-restore-scope"
                    checked={pendingScopedRestore.scope === 'single'}
                    onChange={() =>
                      setPendingScopedRestore((prev) =>
                        prev ? { ...prev, scope: 'single' } : prev
                      )
                    }
                    className="mt-0.5 text-blue-600"
                  />
                  <div className="flex-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Pulihkan 1 kelas saja (Terisolasi Aman)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hanya menimpa 1 kelas tujuan; seluruh kelas lain tetap aman.
                    </div>
                  </div>
                </label>

                {pendingScopedRestore.scope === 'single' && (
                  <div className="pt-2 space-y-2 border-t border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Sumber kelas dari file cadangan:
                      </label>
                      <select
                        value={pendingScopedRestore.sourceClassId}
                        onChange={(e) => {
                          const nextSrcId = e.target.value;
                          const matchedTgt = allClasses.find((c) => c.meta.id === nextSrcId);
                          setPendingScopedRestore((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  sourceClassId: nextSrcId,
                                  targetClassId: matchedTgt ? matchedTgt.meta.id : prev.targetClassId,
                                }
                              : prev
                          );
                        }}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {pendingScopedRestore.payload.classes.map((c) => (
                          <option key={c.meta.id} value={c.meta.id}>
                            {c.meta.name} ({c.students.length} siswa · {c.subjects.length} mapel)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Terapkan ke kelas di aplikasi:
                      </label>
                      <select
                        value={pendingScopedRestore.targetClassId}
                        onChange={(e) =>
                          setPendingScopedRestore((prev) =>
                            prev ? { ...prev, targetClassId: e.target.value } : prev
                          )
                        }
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                      >
                        {allClasses.map((c) => (
                          <option key={c.meta.id} value={c.meta.id}>
                            Timpa kelas: {c.meta.name}
                          </option>
                        ))}
                        {!allClasses.some((c) => c.meta.id === pendingScopedRestore.sourceClassId) && (
                          <option value={pendingScopedRestore.sourceClassId}>
                            + Tambahkan sebagai kelas baru
                          </option>
                        )}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200 dark:border-slate-700 p-3.5 text-xs space-y-2">
                {pendingScopedRestore.payload.classes.length > 1 ? (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Pilih sumber kelas dari file untuk dipulihkan ke {activeClass.meta.name}:
                    </label>
                    <select
                      value={pendingScopedRestore.sourceClassId}
                      onChange={(e) =>
                        setPendingScopedRestore((prev) =>
                          prev ? { ...prev, sourceClassId: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {pendingScopedRestore.payload.classes.map((c) => (
                        <option key={c.meta.id} value={c.meta.id}>
                          {c.meta.name} ({c.students.length} siswa · {c.subjects.length} mapel)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    Hanya kelas{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {isAdmin
                        ? allClasses.find((c) => c.meta.id === pendingScopedRestore.targetClassId)
                            ?.meta.name || pendingScopedRestore.payload.classes[0]?.meta.name
                        : activeClass.meta.name}
                    </strong>{' '}
                    yang akan diperbarui. Kelas lain tetap aman dan tidak akan tertimpa.
                  </div>
                )}
                {isAdmin && allClasses.length > 0 && pendingScopedRestore.payload.classes.length === 1 && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Target kelas di aplikasi:
                    </label>
                    <select
                      value={pendingScopedRestore.targetClassId}
                      onChange={(e) =>
                        setPendingScopedRestore((prev) =>
                          prev ? { ...prev, targetClassId: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {allClasses.map((c) => (
                        <option key={c.meta.id} value={c.meta.id}>
                          Timpa kelas: {c.meta.name}
                        </option>
                      ))}
                      {!allClasses.some(
                        (c) => c.meta.id === pendingScopedRestore.payload.classes[0]?.meta.id
                      ) && (
                        <option value={pendingScopedRestore.payload.classes[0]?.meta.id ?? ''}>
                          + Tambahkan sebagai kelas baru ({pendingScopedRestore.payload.classes[0]?.meta.name})
                        </option>
                      )}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingScopedRestore(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const { payload, scope, sourceClassId, targetClassId } =
                    pendingScopedRestore;
                  if (scope === 'single' || !isAdmin) {
                    const ok = onRestoreBackup(payload, {
                      targetClassId: targetClassId || activeClass.meta.id,
                      sourceClassId,
                      mode: 'replace',
                    });
                    if (ok !== false) {
                      onNotify(
                        'success',
                        '1 kelas berhasil dipulihkan tanpa menimpa kelas lainnya.'
                      );
                    }
                  } else {
                    const ok = onRestoreBackup(payload, { mode: 'replace' });
                    if (ok !== false) {
                      onNotify(
                        'success',
                        `${payload.classes.length} kelas berhasil dipulihkan.`
                      );
                    }
                  }
                  setPendingScopedRestore(null);
                }}
                className="px-4 py-2 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-blue-800 dark:hover:bg-blue-500"
              >
                Ya, Pulihkan Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Backup to Drive Confirmation */}
      <ConfirmDialog
        open={showDriveBackupConfirm}
        variant="primary"
        busy={isDriveBusy}
        title="Unggah Cadangan ke Google Drive?"
        description={
          isAdmin
            ? `Aplikasi akan mengunggah file backup JSON berisi ${allClasses.length} kelas ke Google Drive Anda.`
            : `Aplikasi akan mengunggah file backup JSON khusus kelas ${activeClass.meta.name} ke Google Drive Anda.`
        }
        confirmLabel="Ya, Unggah ke Drive"
        onConfirm={handleConfirmDriveBackup}
        onCancel={() => setShowDriveBackupConfirm(false)}
      />

      {/* Delete Drive Backup Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingDriveDelete)}
        title="Hapus File Cadangan di Google Drive?"
        description={`File "${pendingDriveDelete?.name}" akan dihapus permanen dari Google Drive Anda. Data di aplikasi tetap aman.`}
        confirmLabel="Ya, Hapus dari Drive"
        busy={isDriveBusy}
        onConfirm={handleConfirmDriveDelete}
        onCancel={() => setPendingDriveDelete(null)}
      />

      {/* Create Full-Database Google Sheets Confirmation */}
      <ConfirmDialog
        open={showCreateSheetConfirm}
        variant="primary"
        busy={isSheetBusy}
        title="Buat Backup Database di Google Sheets?"
        description={`Aplikasi akan membuat 1 file Google Sheets baru di Google Drive (${
          workspaceEmail || 'akun Google Drive Anda'
        }) untuk kelas ${activeClass.meta.name} berisi ${
          3 + activeClass.subjects.length
        } sheet: Identitas Sekolah, Identitas Siswa (${
          activeClass.students.length
        } siswa), Leger & Peringkat, serta ${
          activeClass.subjects.length
        } sheet nilai terpisah per mata pelajaran.`}
        confirmLabel="Ya, Buat Google Sheets"
        onConfirm={handleConfirmCreateGoogleSheet}
        onCancel={() => setShowCreateSheetConfirm(false)}
      />

      {/* Update Existing Google Sheets Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingSheetUpdate)}
        variant="primary"
        busy={isSheetBusy}
        title="Perbarui Isi Google Sheets?"
        description={`Seluruh tab di Google Sheets "${pendingSheetUpdate?.name}" (Identitas Sekolah, Identitas Siswa, Leger, dan ${activeClass.subjects.length} sheet mapel) akan diperbarui sesuai data aplikasi saat ini.`}
        confirmLabel="Ya, Update Google Sheets"
        onConfirm={handleConfirmUpdateGoogleSheet}
        onCancel={() => setPendingSheetUpdate(null)}
      />

      {/* Apply Edits Pulled from Google Sheets Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingSheetPull)}
        variant="primary"
        title={`Pulihkan "${pendingSheetPull?.targetClass.meta.name}" dari Google Sheets?`}
        description={
          pendingSheetPull
            ? `Sumber: "${pendingSheetPull.title}". Perubahan terdeteksi: ${formatSheetSyncSummary(
                pendingSheetPull.diff
              )}.${
                pendingSheetPull.diff.warnings.length > 0
                  ? ` Catatan: ${pendingSheetPull.diff.warnings[0]}`
                  : ''
              } Hanya data kelas ${pendingSheetPull.targetClass.meta.name} yang diperbarui; kelas lain tetap aman.`
            : ''
        }
        confirmLabel="Ya, Terapkan Perubahan"
        onConfirm={handleConfirmApplySheetPull}
        onCancel={() => setPendingSheetPull(null)}
      />

      {/* Create Full Multi-Class Google Sheets Confirmation */}
      <ConfirmDialog
        open={showCreateAllSheetsConfirm}
        variant="primary"
        busy={isSheetBusy}
        title="Simpan Database Lengkap ke Google Sheets?"
        description={`Aplikasi akan membuat 1 file Google Sheets multi-sheet rapi di Google Drive (${
          workspaceEmail || 'akun Google Drive Anda'
        }) dengan penamaan kelas & waktu, berisi ${allClasses.length} rombel, direktori guru, siswa, mapel, nilai, dan template rapor.`}
        confirmLabel="Ya, Simpan ke Google Sheets"
        onConfirm={handleConfirmCreateAllClassesGoogleSheet}
        onCancel={() => setShowCreateAllSheetsConfirm(false)}
      />

      {/* Update All-Classes Google Sheet Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingAllSheetsUpdate)}
        variant="primary"
        busy={isSheetBusy}
        title="Perbarui Google Sheets Multi-Kelas?"
        description={`Seluruh tab pada "${pendingAllSheetsUpdate?.name}" akan diperbarui sesuai ${allClasses.length} rombel dan template rapor di aplikasi saat ini.`}
        confirmLabel="Ya, Update Google Sheets"
        onConfirm={handleConfirmUpdateAllClassesGoogleSheet}
        onCancel={() => setPendingAllSheetsUpdate(null)}
      />

      {/* Full Database Raw Reset Confirmation */}
      <ConfirmDialog
        open={showResetDbConfirm}
        busy={isResettingDb}
        title="Kosongkan Seluruh Database Menjadi Aplikasi Mentah?"
        description={`Seluruh ${allClasses.length} rombel, data siswa, mapel, nilai, direktori guru, identitas sekolah, dan template kustom pada perangkat ini akan dihapus permanen. File JSON atau Google Sheets Anda di Drive tetap aman.`}
        confirmLabel="Ya, Kosongkan Semua Database"
        onConfirm={async () => {
          if (!onResetFullDatabase) return;
          setIsResettingDb(true);
          try {
            await onResetFullDatabase();
          } finally {
            setIsResettingDb(false);
            setShowResetDbConfirm(false);
          }
        }}
        onCancel={() => setShowResetDbConfirm(false)}
      />

      {/* Pull & Smart-Merge Main Drive Database Confirmation */}
      <ConfirmDialog
        open={showPullMainDriveConfirm}
        variant="primary"
        busy={isMainDriveBusy}
        title="Muat & Gabungkan Database Utama dari Google Drive?"
        description={`Aplikasi akan mengunduh "${mainDriveSource?.fileName ?? 'Database Utama'}" dari Google Drive dan menggabungkannya secara cerdas per kelas ke database server terpusat tanpa menimpa kelas lain yang tersimpan.`}
        confirmLabel="Ya, Muat & Gabungkan"
        onConfirm={async () => {
          if (!onPullMainDriveDatabase) return;
          setIsMainDriveBusy(true);
          try {
            await onPullMainDriveDatabase();
          } finally {
            setIsMainDriveBusy(false);
            setShowPullMainDriveConfirm(false);
          }
        }}
        onCancel={() => setShowPullMainDriveConfirm(false)}
      />

      {/* Push Server Database to Linked Main Drive Database Confirmation */}
      <ConfirmDialog
        open={showPushMainDriveConfirm}
        variant="primary"
        busy={isMainDriveBusy}
        title="Perbarui File Database Utama di Google Drive?"
        description={`Seluruh ${allClasses.length} rombel pada database server terpusat akan dituliskan ke "${mainDriveSource?.fileName ?? 'Database Utama'}" di Google Drive.`}
        confirmLabel="Ya, Perbarui di Drive"
        onConfirm={async () => {
          if (!onPushMainDriveDatabase) return;
          setIsMainDriveBusy(true);
          try {
            await onPushMainDriveDatabase();
          } finally {
            setIsMainDriveBusy(false);
            setShowPushMainDriveConfirm(false);
          }
        }}
        onCancel={() => setShowPushMainDriveConfirm(false)}
      />
    </div>
  );
}
