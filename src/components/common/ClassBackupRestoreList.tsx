import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardDrive,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { getWorkspaceAccessToken } from '../../services/firebase';
import {
  backupJsonToGoogleDrive,
  createFullDatabaseGoogleSheet,
  downloadDriveBackup,
  listDriveBackups,
  listDriveSpreadsheets,
  readAndParseGoogleSheet,
  readAndRestoreAllClassesGoogleSheet,
  type DriveFileInfo,
} from '../../services/googleWorkspace';
import type {
  ClassBundle,
  RaporTemplateStore,
  WorkspaceBackupPayload,
} from '../../types/nilai';
import {
  buildClassBackupFileName,
  buildSingleClassBackupPayload,
  classifyDriveBackupFile,
  findMatchingClassInBackup,
  type RestoreBackupOptions,
} from '../../utils/backupRestore';
import { formatSheetSyncSummary, type SheetSyncDiffSummary } from '../../utils/sheetsSync';
import { ConfirmDialog } from './ConfirmDialog';

interface ClassBackupRestoreListProps {
  classes: ClassBundle[];
  activeClassId?: string;
  raporTemplates: RaporTemplateStore;
  isAdmin: boolean;
  workspaceEmail?: string | null;
  onRestoreBackup: (
    payload: WorkspaceBackupPayload,
    options?: RestoreBackupOptions
  ) => boolean | void;
  onRequestGoogleSignIn: () => Promise<string | null>;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

interface PendingScopedJsonRestore {
  targetClass: ClassBundle;
  payload: WorkspaceBackupPayload;
  selectedSourceClassId: string;
  sourceLabel: string;
}

interface PendingScopedSheetPull {
  targetClass: ClassBundle;
  sheetTitle: string;
  diff: SheetSyncDiffSummary;
}

export function ClassBackupRestoreList({
  classes,
  activeClassId,
  raporTemplates,
  isAdmin,
  workspaceEmail,
  onRestoreBackup,
  onRequestGoogleSignIn,
  onNotify,
}: ClassBackupRestoreListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [busyClassId, setBusyClassId] = useState<string | null>(null);

  // Scoped JSON file picker
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const uploadTargetClassRef = useRef<ClassBundle | null>(null);

  // Confirmations
  const [pendingJsonRestore, setPendingJsonRestore] =
    useState<PendingScopedJsonRestore | null>(null);
  const [pendingDriveJsonUpload, setPendingDriveJsonUpload] =
    useState<ClassBundle | null>(null);
  const [pendingDriveSheetCreate, setPendingDriveSheetCreate] =
    useState<ClassBundle | null>(null);
  const [pendingScopedSheetPull, setPendingScopedSheetPull] =
    useState<PendingScopedSheetPull | null>(null);

  // Drive picker modal per class
  const [driveModalTargetClass, setDriveModalTargetClass] =
    useState<ClassBundle | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFileInfo[]>([]);
  const [isLoadingDriveModal, setIsLoadingDriveModal] = useState(false);
  const [showAllDriveFiles, setShowAllDriveFiles] = useState(false);

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.meta.name.toLowerCase().includes(q) ||
        c.meta.phase.toLowerCase().includes(q) ||
        (c.meta.classIdentity?.teacherName || '').toLowerCase().includes(q)
    );
  }, [classes, searchQuery]);

  const ensureToken = async (): Promise<string | null> => {
    let token = getWorkspaceAccessToken();
    if (!token) {
      token = await onRequestGoogleSignIn();
    }
    if (!token) {
      onNotify(
        'error',
        'Koneksi Google Drive & Sheets diperlukan untuk melanjutkan.'
      );
      return null;
    }
    return token;
  };

  const handleDownloadClassJson = (cls: ClassBundle) => {
    const payload = buildSingleClassBackupPayload(cls, raporTemplates);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildClassBackupFileName(cls);
    a.click();
    URL.revokeObjectURL(url);
    onNotify(
      'success',
      `Backup JSON khusus "${cls.meta.name}" (${cls.students.length} siswa) berhasil diunduh.`
    );
  };

  const handleTriggerClassJsonRestore = (cls: ClassBundle) => {
    uploadTargetClassRef.current = cls;
    jsonInputRef.current?.click();
  };

  const handleClassJsonFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetClass = uploadTargetClassRef.current;
    uploadTargetClassRef.current = null;
    if (!file || !targetClass) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as WorkspaceBackupPayload;
      if (!Array.isArray(parsed.classes) || parsed.classes.length === 0) {
        onNotify('error', 'Format file backup JSON tidak valid atau kosong.');
        return;
      }

      const match = findMatchingClassInBackup(parsed, targetClass);
      const defaultSourceId =
        match.matched?.meta.id ?? parsed.classes[0]?.meta.id ?? '';

      setPendingJsonRestore({
        targetClass,
        payload: parsed,
        selectedSourceClassId: defaultSourceId,
        sourceLabel: file.name,
      });
    } catch {
      onNotify('error', 'Gagal membaca file backup JSON.');
    }
  };

  const handleConfirmDriveJsonUpload = async () => {
    if (!pendingDriveJsonUpload) return;
    const cls = pendingDriveJsonUpload;
    setBusyClassId(cls.meta.id);
    try {
      const token = await ensureToken();
      if (!token) return;
      const payload = buildSingleClassBackupPayload(cls, raporTemplates);
      const fileName = buildClassBackupFileName(cls);
      const uploaded = await backupJsonToGoogleDrive(token, payload, fileName, {
        kind: 'manual_backup_json',
        classId: cls.meta.id,
      });
      setDriveFiles((prev) => [uploaded, ...prev.filter((f) => f.id !== uploaded.id)]);
      onNotify(
        'success',
        `Cadangan JSON khusus "${cls.meta.name}" tersimpan di Drive (${uploaded.name}).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : `Gagal mengunggah backup "${cls.meta.name}" ke Drive.`
      );
    } finally {
      setBusyClassId(null);
      setPendingDriveJsonUpload(null);
    }
  };

  const handleConfirmDriveSheetCreate = async () => {
    if (!pendingDriveSheetCreate) return;
    const cls = pendingDriveSheetCreate;
    setBusyClassId(cls.meta.id);
    try {
      const token = await ensureToken();
      if (!token) return;
      const created = await createFullDatabaseGoogleSheet(token, cls);
      setDriveFiles((prev) => [
        {
          id: created.spreadsheetId,
          name: created.title,
          webViewLink: created.spreadsheetUrl,
          modifiedTime: new Date().toISOString(),
          mimeType: 'application/vnd.google-apps.spreadsheet',
          appProperties: {
            app: 'nilaibaik',
            kind: 'database_crud',
            classId: cls.meta.id,
          },
        },
        ...prev.filter((f) => f.id !== created.spreadsheetId),
      ]);
      onNotify(
        'success',
        `Google Sheets khusus "${cls.meta.name}" berhasil dibuat (${created.title}).`
      );
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : `Gagal membuat Google Sheets untuk "${cls.meta.name}".`
      );
    } finally {
      setBusyClassId(null);
      setPendingDriveSheetCreate(null);
    }
  };

  const openDriveRestoreModal = async (cls: ClassBundle) => {
    setDriveModalTargetClass(cls);
    setShowAllDriveFiles(false);
    setIsLoadingDriveModal(true);
    try {
      const token = await ensureToken();
      if (!token) {
        setDriveModalTargetClass(null);
        return;
      }
      const [jsons, sheets] = await Promise.all([
        listDriveBackups(token),
        listDriveSpreadsheets(token),
      ]);
      const combined = [...sheets, ...jsons].sort((a, b) => {
        const ta = a.modifiedTime ? Date.parse(a.modifiedTime) : 0;
        const tb = b.modifiedTime ? Date.parse(b.modifiedTime) : 0;
        return tb - ta;
      });
      setDriveFiles(combined);
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat daftar cadangan Google Drive.'
      );
    } finally {
      setIsLoadingDriveModal(false);
    }
  };

  const handlePickDriveFileForClass = async (file: DriveFileInfo) => {
    const targetClass = driveModalTargetClass;
    if (!targetClass) return;

    setBusyClassId(targetClass.meta.id);
    setIsLoadingDriveModal(true);
    try {
      const token = await ensureToken();
      if (!token) return;

      const classified = classifyDriveBackupFile(file, classes);

      if (classified.kind === 'single_class_json' || classified.kind === 'all_classes_json') {
        const payload = await downloadDriveBackup(token, file.id);
        if (!Array.isArray(payload.classes) || payload.classes.length === 0) {
          onNotify('error', `File "${file.name}" tidak memiliki data kelas yang valid.`);
          return;
        }
        const match = findMatchingClassInBackup(payload, targetClass);
        const defaultSourceId =
          match.matched?.meta.id ?? payload.classes[0]?.meta.id ?? '';
        setDriveModalTargetClass(null);
        setPendingJsonRestore({
          targetClass,
          payload,
          selectedSourceClassId: defaultSourceId,
          sourceLabel: `Google Drive: ${file.name}`,
        });
        return;
      }

      if (classified.kind === 'all_classes_sheet') {
        const { title, payload } = await readAndRestoreAllClassesGoogleSheet(
          token,
          file.id,
          raporTemplates
        );
        if (!Array.isArray(payload.classes) || payload.classes.length === 0) {
          onNotify('error', `Google Sheets "${title}" belum memuat data kelas.`);
          return;
        }
        const match = findMatchingClassInBackup(payload, targetClass);
        const defaultSourceId =
          match.matched?.meta.id ?? payload.classes[0]?.meta.id ?? '';
        setDriveModalTargetClass(null);
        setPendingJsonRestore({
          targetClass,
          payload,
          selectedSourceClassId: defaultSourceId,
          sourceLabel: `Google Sheets: ${title}`,
        });
        return;
      }

      // single_class_sheet (database_crud)
      const { title, diff } = await readAndParseGoogleSheet(
        token,
        file.id,
        targetClass
      );
      setDriveModalTargetClass(null);
      setPendingScopedSheetPull({
        targetClass,
        sheetTitle: title || file.name,
        diff,
      });
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error
          ? err.message
          : `Gagal membaca file "${file.name}" dari Google Drive.`
      );
    } finally {
      setBusyClassId(null);
      setIsLoadingDriveModal(false);
    }
  };

  const modalFilteredDriveFiles = useMemo(() => {
    if (!driveModalTargetClass) return [];
    const targetId = driveModalTargetClass.meta.id;
    const classifiedList = driveFiles.map((file) => ({
      file,
      info: classifyDriveBackupFile(file, classes),
    }));

    if (showAllDriveFiles) {
      return classifiedList;
    }

    const scoped = classifiedList.filter(
      ({ info }) => info.matchedClassId === targetId
    );
    return scoped.length > 0 ? scoped : classifiedList;
  }, [driveModalTargetClass, driveFiles, classes, showAllDriveFiles]);

  const modalHasDirectMatches = useMemo(() => {
    if (!driveModalTargetClass) return false;
    return driveFiles.some(
      (file) => classifyDriveBackupFile(file, classes).matchedClassId === driveModalTargetClass.meta.id
    );
  }, [driveFiles, classes, driveModalTargetClass]);

  return (
    <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 shadow-xs overflow-hidden">
      <input
        ref={jsonInputRef}
        type="file"
        accept=".json"
        onChange={handleClassJsonFileSelected}
        className="hidden"
      />

      {/* Section Header */}
      <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {isAdmin
                ? `Daftar Backup & Restore Per Kelas (${classes.length} Rombel)`
                : 'Backup & Restore Kelas Ini (Terisolasi Aman)'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed max-w-2xl">
              Setiap tombol bekerja khusus pada 1 kelas terpilih saja. Memulihkan satu kelas tidak akan menimpa, menghapus, atau mengubah data kelas lainnya.
            </p>
          </div>
        </div>

        {isAdmin && classes.length > 3 && (
          <div className="relative w-full lg:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama kelas / wali..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        )}
      </div>

      {/* Class List Table */}
      {filteredClasses.length === 0 ? (
        <div className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
          {classes.length === 0
            ? 'Belum ada kelas di database. Buat kelas baru atau pulihkan cadangan di bawah.'
            : 'Tidak ada kelas yang cocok dengan kata kunci pencarian.'}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-[#F8FAFC] dark:bg-[#17223B] border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-6 py-3">Kelas &amp; Wali Kelas</th>
                <th className="px-4 py-3 text-center whitespace-nowrap">Data Kelas</th>
                <th className="px-4 py-3">Backup Per Kelas</th>
                <th className="px-6 py-3 text-right">Restore Per Kelas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredClasses.map((cls) => {
                const isRowBusy = busyClassId === cls.meta.id;
                const isCurrentActive = cls.meta.id === activeClassId;
                const updatedText = cls.meta.updatedAt
                  ? new Date(cls.meta.updatedAt).toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '–';

                return (
                  <tr
                    key={cls.meta.id}
                    className={`transition-colors ${
                      isCurrentActive
                        ? 'bg-blue-50/35 dark:bg-blue-950/20'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="px-6 py-3.5 align-middle min-w-[200px]">
                      <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <span>{cls.meta.name}</span>
                        {isCurrentActive && isAdmin && (
                          <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                            · Aktif
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[260px]">
                        {cls.meta.phase} · Wali: {cls.meta.classIdentity?.teacherName || 'Belum diisi'}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-middle text-center whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                        {cls.students.length} siswa · {cls.subjects.length} mapel
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums mt-0.5">
                        Diubah: {updatedText}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-middle">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleDownloadClassJson(cls)}
                          title={`Unduh backup JSON khusus ${cls.meta.name}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                          JSON
                        </button>

                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => setPendingDriveJsonUpload(cls)}
                          title={`Unggah backup JSON khusus ${cls.meta.name} ke Google Drive`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/50 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          Drive
                        </button>

                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => setPendingDriveSheetCreate(cls)}
                          title={`Buat file Google Sheets CRUD khusus ${cls.meta.name}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          Sheets
                        </button>
                      </div>
                    </td>

                    <td className="px-6 py-3.5 align-middle text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleTriggerClassJsonRestore(cls)}
                          title={`Pulihkan ${cls.meta.name} dari file JSON lokal tanpa menimpa kelas lain`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F172A] dark:bg-slate-700 text-white font-semibold hover:bg-slate-800 dark:hover:bg-slate-600 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Restore JSON
                        </button>

                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => void openDriveRestoreModal(cls)}
                          title={`Pulihkan ${cls.meta.name} dari cadangan Google Drive atau Google Sheets`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 dark:bg-blue-600 text-white font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          Pulihkan Drive
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Drive / Sheets Picker Modal Scoped to One Class */}
      {driveModalTargetClass && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
              <div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  Pulihkan Kelas &ldquo;{driveModalTargetClass.meta.name}&rdquo; dari Drive
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Pilih file JSON atau Google Sheets. Pemulihan hanya diterapkan ke kelas{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {driveModalTargetClass.meta.name}
                  </strong>{' '}
                  dan tidak mengubah kelas lain.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDriveModalTargetClass(null)}
                aria-label="Tutup jendela pilih file Drive"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalHasDirectMatches && (
              <div className="px-5 py-2.5 bg-[#F8FAFC] dark:bg-[#17223B] border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-slate-300">
                  {showAllDriveFiles
                    ? 'Menampilkan semua file NILAIBAIK di Drive'
                    : `Menampilkan file yang cocok dengan ${driveModalTargetClass.meta.name}`}
                </span>
                <button
                  type="button"
                  onClick={() => setShowAllDriveFiles((v) => !v)}
                  className="font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  {showAllDriveFiles
                    ? `Filter Khusus ${driveModalTargetClass.meta.name}`
                    : 'Tampilkan Semua File Drive'}
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {isLoadingDriveModal ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                  <span>Memuat daftar file dari Google Drive...</span>
                </div>
              ) : modalFilteredDriveFiles.length === 0 ? (
                <div className="py-12 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada file cadangan NILAIBAIK di Google Drive Anda.
                </div>
              ) : (
                modalFilteredDriveFiles.map(({ file, info }) => {
                  const isSheet =
                    file.mimeType === 'application/vnd.google-apps.spreadsheet';
                  const isMatch = info.matchedClassId === driveModalTargetClass.meta.id;
                  return (
                    <div
                      key={file.id}
                      className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {isSheet ? (
                            <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          ) : (
                            <HardDrive className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                          )}
                          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {file.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 pl-6 mt-0.5">
                          {info.kind === 'all_classes_sheet'
                            ? 'Google Sheets Multi-Kelas'
                            : info.kind === 'single_class_sheet'
                            ? 'Google Sheets 1 Kelas'
                            : info.kind === 'all_classes_json'
                            ? 'JSON Multi-Kelas'
                            : 'JSON 1 Kelas'}
                          {isMatch ? ` · Cocok dengan ${driveModalTargetClass.meta.name}` : ''}
                          {file.modifiedTime
                            ? ` · ${new Date(file.modifiedTime).toLocaleString('id-ID')}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 pl-6 sm:pl-0">
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Buka ${file.name}`}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => void handlePickDriveFileForClass(file)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 dark:bg-blue-600 text-white font-semibold hover:bg-blue-800 dark:hover:bg-blue-500 whitespace-nowrap"
                        >
                          <ArrowDownToLine className="w-3.5 h-3.5" />
                          Pilih &amp; Pulihkan
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Scoped Per-Class JSON / Multi-Class-Extracted Restore Confirmation */}
      {pendingJsonRestore && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4">
            <div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white">
                Pulihkan Khusus Kelas &ldquo;{pendingJsonRestore.targetClass.meta.name}&rdquo;?
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                Sumber: <strong className="text-slate-800 dark:text-slate-200">{pendingJsonRestore.sourceLabel}</strong>.
                Hanya data siswa, mapel, nilai, dan pengaturan untuk kelas{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {pendingJsonRestore.targetClass.meta.name}
                </strong>{' '}
                yang akan diperbarui. Kelas lain tetap aman dan tidak akan tertimpa.
              </p>
            </div>

            {pendingJsonRestore.payload.classes.length > 1 && (
              <div className="rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5">
                <label
                  htmlFor="scoped-restore-source-class"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  File ini berisi {pendingJsonRestore.payload.classes.length} kelas. Pilih sumber kelas yang akan dipulihkan ke {pendingJsonRestore.targetClass.meta.name}:
                </label>
                <select
                  id="scoped-restore-source-class"
                  value={pendingJsonRestore.selectedSourceClassId}
                  onChange={(e) =>
                    setPendingJsonRestore((prev) =>
                      prev ? { ...prev, selectedSourceClassId: e.target.value } : prev
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {pendingJsonRestore.payload.classes.map((srcCls) => (
                    <option key={srcCls.meta.id} value={srcCls.meta.id}>
                      {srcCls.meta.name} ({srcCls.students.length} siswa · {srcCls.subjects.length} mapel)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingJsonRestore(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = onRestoreBackup(pendingJsonRestore.payload, {
                    targetClassId: pendingJsonRestore.targetClass.meta.id,
                    sourceClassId: pendingJsonRestore.selectedSourceClassId,
                    mode: 'replace',
                  });
                  if (ok !== false) {
                    onNotify(
                      'success',
                      `Data kelas "${pendingJsonRestore.targetClass.meta.name}" berhasil dipulihkan tanpa mengubah kelas lain.`
                    );
                  }
                  setPendingJsonRestore(null);
                }}
                className="px-4 py-2 rounded-xl bg-blue-700 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-blue-800 dark:hover:bg-blue-500"
              >
                Ya, Pulihkan Kelas Ini
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scoped Single-Class Sheet Pull Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingScopedSheetPull)}
        variant="primary"
        title={`Pulihkan "${pendingScopedSheetPull?.targetClass.meta.name}" dari Google Sheets?`}
        description={
          pendingScopedSheetPull
            ? `Sumber: "${pendingScopedSheetPull.sheetTitle}". Perubahan terdeteksi: ${formatSheetSyncSummary(
                pendingScopedSheetPull.diff
              )}. Pemulihan hanya mengubah kelas ${pendingScopedSheetPull.targetClass.meta.name}; kelas lain tetap aman.`
            : ''
        }
        confirmLabel="Ya, Pulihkan Kelas Ini"
        onConfirm={() => {
          if (pendingScopedSheetPull) {
            const singlePayload = buildSingleClassBackupPayload(
              pendingScopedSheetPull.diff.updatedBundle
            );
            const ok = onRestoreBackup(singlePayload, {
              targetClassId: pendingScopedSheetPull.targetClass.meta.id,
              mode: 'replace',
            });
            if (ok !== false) {
              onNotify(
                'success',
                `Data kelas "${pendingScopedSheetPull.targetClass.meta.name}" dipulihkan dari Google Sheets.`
              );
            }
          }
          setPendingScopedSheetPull(null);
        }}
        onCancel={() => setPendingScopedSheetPull(null)}
      />

      {/* Upload Single-Class JSON to Drive Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingDriveJsonUpload)}
        variant="primary"
        busy={Boolean(pendingDriveJsonUpload && busyClassId === pendingDriveJsonUpload.meta.id)}
        title={`Unggah Backup JSON "${pendingDriveJsonUpload?.meta.name}" ke Drive?`}
        description={`Aplikasi akan mengunggah file backup JSON khusus untuk 1 kelas (${pendingDriveJsonUpload?.meta.name}, ${pendingDriveJsonUpload?.students.length ?? 0} siswa) ke Google Drive (${workspaceEmail || 'akun Google terhubung'}).`}
        confirmLabel="Ya, Unggah ke Drive"
        onConfirm={handleConfirmDriveJsonUpload}
        onCancel={() => setPendingDriveJsonUpload(null)}
      />

      {/* Create Single-Class CRUD Google Sheet Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingDriveSheetCreate)}
        variant="primary"
        busy={Boolean(pendingDriveSheetCreate && busyClassId === pendingDriveSheetCreate.meta.id)}
        title={`Buat Google Sheets Khusus "${pendingDriveSheetCreate?.meta.name}"?`}
        description={`Aplikasi akan membuat 1 file Google Sheets terpisah di Google Drive untuk kelas ${pendingDriveSheetCreate?.meta.name} berisi ${
          3 + (pendingDriveSheetCreate?.subjects.length ?? 0)
        } tab (Sekolah, Siswa, Leger, dan tiap mata pelajaran).`}
        confirmLabel="Ya, Buat Google Sheets"
        onConfirm={handleConfirmDriveSheetCreate}
        onCancel={() => setPendingDriveSheetCreate(null)}
      />
    </section>
  );
}
