import { createEmptyClassBundle } from '../data/seedData';
import type {
  CentralWorkspaceSnapshot,
  CentralWorkspaceVersionInfo,
  ClassBundle,
  MainDriveDatabaseRef,
  RaporTemplateStore,
  SchoolIdentity,
  TeacherAccount,
  UserRole,
} from '../types/nilai';
import type { CentralMergePayload } from '../utils/workspaceMerge';
import {
  downloadDriveBackup,
  getDriveFileMeta,
  readAndParseGoogleSheet,
  readAndRestoreAllClassesGoogleSheet,
  updateAllClassesGoogleSheet,
  updateDriveJsonBackup,
  updateFullDatabaseGoogleSheet,
} from './googleWorkspace';
import {
  fetchWorkspaceFromSupabase,
  fetchWorkspaceVersionFromSupabase,
  getSupabaseConfigInfo,
  mergeToSupabaseWorkspace,
  replaceMainDatabaseInSupabase,
  subscribeSupabaseWorkspaceChanges,
  testSupabaseConnection,
  updateMainDriveConfigInSupabase,
  type SupabaseConfigInfo,
  type SupabaseDiagnosticsResult,
} from './supabase';

export type { SupabaseConfigInfo, SupabaseDiagnosticsResult };
export {
  getSupabaseConfigInfo,
  subscribeSupabaseWorkspaceChanges,
  testSupabaseConnection,
};

async function parseApiResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }
  if (!res.ok || !json || typeof json !== 'object') {
    const errMsg =
      json && typeof json.error === 'string' ? json.error : fallbackMsg;
    throw new Error(errMsg);
  }
  return json as T;
}

export async function fetchLegacyServerWorkspace(): Promise<CentralWorkspaceSnapshot> {
  const res = await fetch('/api/workspace', {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  return parseApiResponse<CentralWorkspaceSnapshot>(
    res,
    'Gagal memuat database lama dari server.'
  );
}

export async function fetchCentralWorkspace(): Promise<CentralWorkspaceSnapshot> {
  if (getSupabaseConfigInfo().isConfigured) {
    return fetchWorkspaceFromSupabase();
  }
  return fetchLegacyServerWorkspace();
}

export async function fetchCentralWorkspaceVersion(): Promise<CentralWorkspaceVersionInfo> {
  if (getSupabaseConfigInfo().isConfigured) {
    return fetchWorkspaceVersionFromSupabase();
  }
  const res = await fetch('/api/workspace/version', {
    method: 'GET',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  return parseApiResponse<CentralWorkspaceVersionInfo>(
    res,
    'Gagal memeriksa versi database.'
  );
}

export async function mergeToCentralWorkspace(
  payload: CentralMergePayload
): Promise<CentralWorkspaceSnapshot> {
  if (getSupabaseConfigInfo().isConfigured) {
    return mergeToSupabaseWorkspace(payload);
  }
  const res = await fetch('/api/workspace/merge', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<CentralWorkspaceSnapshot>(
    res,
    'Gagal menyimpan perubahan ke database terpusat.'
  );
}

export async function replaceMainDatabaseOnServer(params: {
  classes: ClassBundle[];
  activeClassId?: string;
  raporTemplates?: RaporTemplateStore;
  teacherAccounts?: TeacherAccount[];
  globalSchoolIdentity?: SchoolIdentity;
  mainDriveSource?: MainDriveDatabaseRef | null;
  mergeExisting?: boolean;
}): Promise<CentralWorkspaceSnapshot> {
  if (getSupabaseConfigInfo().isConfigured) {
    return replaceMainDatabaseInSupabase(params);
  }
  const res = await fetch('/api/workspace/set-main-database', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiResponse<CentralWorkspaceSnapshot>(
    res,
    'Gagal menetapkan database utama.'
  );
}

export async function updateMainDriveConfigOnServer(
  mainDriveSource: MainDriveDatabaseRef | null
): Promise<CentralWorkspaceSnapshot> {
  if (getSupabaseConfigInfo().isConfigured) {
    return updateMainDriveConfigInSupabase(mainDriveSource);
  }
  const res = await fetch('/api/workspace/main-drive-config', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mainDriveSource }),
  });
  return parseApiResponse<CentralWorkspaceSnapshot>(
    res,
    'Gagal memperbarui tautan Database Utama Google Drive.'
  );
}

export async function syncFromMainDriveIfConnected(params: {
  accessToken: string;
  mainDriveSource: MainDriveDatabaseRef;
  fallbackTemplates: RaporTemplateStore;
  existingClasses: ClassBundle[];
  forcePull?: boolean;
  scopeRole?: UserRole;
}): Promise<{
  snapshot: CentralWorkspaceSnapshot;
  pulledFromDrive: boolean;
  message?: string;
}> {
  const {
    accessToken,
    mainDriveSource,
    fallbackTemplates,
    existingClasses,
    forcePull = false,
  } = params;

  const meta = await getDriveFileMeta(accessToken, mainDriveSource.fileId);
  const remoteModified = meta.modifiedTime || '';
  const knownModified = mainDriveSource.lastModifiedTime || '';

  if (!forcePull && knownModified && remoteModified && remoteModified === knownModified) {
    const current = await fetchCentralWorkspace();
    return {
      snapshot: current,
      pulledFromDrive: false,
    };
  }

  let incomingClasses: ClassBundle[] = [];
  let activeClassId = '';
  let raporTemplates: RaporTemplateStore | undefined;
  let teacherAccounts: TeacherAccount[] | undefined;
  let globalSchoolIdentity: SchoolIdentity | undefined;

  if (mainDriveSource.kind === 'all_classes_json') {
    const payload = await downloadDriveBackup(accessToken, mainDriveSource.fileId);
    if (!Array.isArray(payload.classes) || payload.classes.length === 0) {
      throw new Error('File JSON Database Utama di Drive tidak memuat kelas valid.');
    }
    incomingClasses = payload.classes;
    activeClassId = payload.activeClassId || payload.classes[0]?.meta.id || '';
    raporTemplates = payload.raporTemplates;
    teacherAccounts = payload.teacherAccounts;
    globalSchoolIdentity = payload.globalSchoolIdentity;
  } else if (mainDriveSource.kind === 'all_classes_sheet') {
    const restored = await readAndRestoreAllClassesGoogleSheet(
      accessToken,
      mainDriveSource.fileId,
      fallbackTemplates
    );
    if (!Array.isArray(restored.payload.classes) || restored.payload.classes.length === 0) {
      throw new Error('Google Sheets Database Utama belum memuat data kelas.');
    }
    incomingClasses = restored.payload.classes;
    activeClassId =
      restored.payload.activeClassId || restored.payload.classes[0]?.meta.id || '';
    raporTemplates = restored.payload.raporTemplates;
    teacherAccounts = restored.payload.teacherAccounts;
    globalSchoolIdentity = restored.payload.globalSchoolIdentity;
  } else {
    const seed =
      existingClasses[0] ??
      createEmptyClassBundle({
        name:
          (meta.name || mainDriveSource.fileName)
            .replace(/^NILAIBAIK\s*-\s*/i, '')
            .trim() || 'Kelas Utama',
      });
    const { diff } = await readAndParseGoogleSheet(
      accessToken,
      mainDriveSource.fileId,
      seed
    );
    incomingClasses = [diff.updatedBundle];
    activeClassId = diff.updatedBundle.meta.id;
  }

  const nextRef: MainDriveDatabaseRef = {
    ...mainDriveSource,
    fileName: meta.name || mainDriveSource.fileName,
    webViewLink: meta.webViewLink || mainDriveSource.webViewLink,
    lastModifiedTime: remoteModified || mainDriveSource.lastModifiedTime,
    lastSyncedAt: new Date().toISOString(),
  };

  const mergedSnapshot = await mergeToCentralWorkspace({
    classes: incomingClasses,
    activeClassId,
    raporTemplates,
    teacherAccounts,
    globalSchoolIdentity,
    scopeRole: params.scopeRole ?? 'admin',
    mergeMode: 'non_destructive',
    mainDriveSource: nextRef,
  });

  return {
    snapshot: mergedSnapshot,
    pulledFromDrive: true,
    message: `Database Utama Drive "${nextRef.fileName}" dimuat & digabungkan (${incomingClasses.length} kelas).`,
  };
}

export async function pushMainDatabaseToDrive(params: {
  accessToken: string;
  mainDriveSource: MainDriveDatabaseRef;
  classes: ClassBundle[];
  activeClassId: string;
  raporTemplates: RaporTemplateStore;
  teacherAccounts: TeacherAccount[];
  globalSchoolIdentity: SchoolIdentity;
}): Promise<CentralWorkspaceSnapshot> {
  const {
    accessToken,
    mainDriveSource,
    classes,
    activeClassId,
    raporTemplates,
    teacherAccounts,
    globalSchoolIdentity,
  } = params;

  let nextRef: MainDriveDatabaseRef = {
    ...mainDriveSource,
    lastSyncedAt: new Date().toISOString(),
  };

  if (mainDriveSource.kind === 'all_classes_json') {
    const updatedFile = await updateDriveJsonBackup(
      accessToken,
      mainDriveSource.fileId,
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        activeClassId,
        classes,
        raporTemplates,
        teacherAccounts,
        globalSchoolIdentity,
      },
      mainDriveSource.fileName,
      { kind: 'manual_backup_json' }
    );
    nextRef = {
      ...nextRef,
      fileName: updatedFile.name || nextRef.fileName,
      webViewLink: updatedFile.webViewLink || nextRef.webViewLink,
      lastModifiedTime: updatedFile.modifiedTime || nextRef.lastModifiedTime,
    };
  } else if (mainDriveSource.kind === 'all_classes_sheet') {
    const updatedSheet = await updateAllClassesGoogleSheet(
      accessToken,
      mainDriveSource.fileId,
      classes,
      activeClassId,
      raporTemplates,
      { teacherAccounts, globalSchoolIdentity }
    );
    const meta = await getDriveFileMeta(accessToken, mainDriveSource.fileId).catch(
      () => null
    );
    nextRef = {
      ...nextRef,
      fileName: updatedSheet.title || nextRef.fileName,
      webViewLink: updatedSheet.spreadsheetUrl || nextRef.webViewLink,
      lastModifiedTime: meta?.modifiedTime || new Date().toISOString(),
    };
  } else {
    const targetBundle =
      classes.find((c) => c.meta.id === activeClassId) ?? classes[0];
    if (!targetBundle) {
      throw new Error('Tidak ada kelas aktif untuk diperbarui ke Google Sheets.');
    }
    const updatedSheet = await updateFullDatabaseGoogleSheet(
      accessToken,
      mainDriveSource.fileId,
      targetBundle
    );
    const meta = await getDriveFileMeta(accessToken, mainDriveSource.fileId).catch(
      () => null
    );
    nextRef = {
      ...nextRef,
      fileName: updatedSheet.title || nextRef.fileName,
      webViewLink: updatedSheet.spreadsheetUrl || nextRef.webViewLink,
      lastModifiedTime: meta?.modifiedTime || new Date().toISOString(),
    };
  }

  return updateMainDriveConfigOnServer(nextRef);
}
