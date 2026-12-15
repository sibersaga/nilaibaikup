import { createDefaultSchoolIdentity, stripSampleClasses } from '../data/seedData';
import type {
  CentralWorkspaceSnapshot,
  ClassBundle,
  MainDriveDatabaseRef,
  RaporTemplateStore,
  SchoolIdentity,
  TeacherAccount,
} from '../types/nilai';
import {
  normalizeRaporTemplate,
  PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI,
} from './raporTemplates';
import {
  createEmptyCentralWorkspaceSnapshot,
  syncAssignedTeachersAcrossClasses,
} from './workspaceMerge';

export const DEFAULT_SUPABASE_URL = 'https://adlfdmozthbudhoxqgmg.supabase.co';
export const SUPABASE_GLOBAL_ROW_ID = 'main';
export const SUPABASE_GLOBAL_TABLE = 'workspace_global';
export const SUPABASE_CLASSES_TABLE = 'workspace_classes';

export function normalizeSupabaseProjectUrl(rawUrl: string | null | undefined): string {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return DEFAULT_SUPABASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // Fallback below if partial string
  }
  return trimmed
    .replace(/\/+(rest|auth|storage|functions)\/v\d+\/?$/i, '')
    .replace(/\/+$/, '') || DEFAULT_SUPABASE_URL;
}

export interface SupabaseGlobalRow {
  id: string;
  revision: number | string | null;
  active_class_id: string | null;
  rapor_templates: unknown;
  teacher_accounts: unknown;
  global_school_identity: unknown;
  main_drive_source: unknown;
  updated_at: string | null;
}

export interface SupabaseClassRow {
  id: string;
  name: string;
  phase: string | null;
  bundle: unknown;
  revision: number | string | null;
  updated_at: string | null;
}

export type SupabaseErrorCategory =
  | 'not_configured'
  | 'missing_tables'
  | 'rls_denied'
  | 'invalid_key'
  | 'network'
  | 'unknown';

export const SUPABASE_SCHEMA_SQL = `-- ============================================================================
-- NILAIBAIK · Skema Database Utama Supabase (Tabel Per Kelas & Pengaturan Global)
-- Jalankan skrip ini 1x di Supabase Dashboard -> SQL Editor -> New query
-- ============================================================================

-- 1. Tabel pengaturan global sekolah, daftar akun guru & template rapor
CREATE TABLE IF NOT EXISTS public.workspace_global (
  id TEXT PRIMARY KEY DEFAULT 'main',
  revision BIGINT NOT NULL DEFAULT 0,
  active_class_id TEXT NOT NULL DEFAULT '',
  rapor_templates JSONB NOT NULL DEFAULT '{}'::jsonb,
  teacher_accounts JSONB NOT NULL DEFAULT '[]'::jsonb,
  global_school_identity JSONB NOT NULL DEFAULT '{}'::jsonb,
  main_drive_source JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 2. Tabel data per kelas (terisolasi per baris id kelas agar tidak menimpa kelas lain)
CREATE TABLE IF NOT EXISTS public.workspace_classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'Fase C',
  bundle JSONB NOT NULL,
  revision BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_workspace_classes_updated_at
  ON public.workspace_classes (updated_at DESC);

-- 3. Pastikan baris global awal tersedia
INSERT INTO public.workspace_global (id, revision, active_class_id)
VALUES ('main', 0, '')
ON CONFLICT (id) DO NOTHING;

-- 4. Fungsi & trigger stempel waktu updated_at otomatis
CREATE OR REPLACE FUNCTION public.nilaibaik_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_workspace_global_updated_at ON public.workspace_global;
CREATE TRIGGER trg_workspace_global_updated_at
  BEFORE UPDATE ON public.workspace_global
  FOR EACH ROW EXECUTE FUNCTION public.nilaibaik_set_updated_at();

DROP TRIGGER IF EXISTS trg_workspace_classes_updated_at ON public.workspace_classes;
CREATE TRIGGER trg_workspace_classes_updated_at
  BEFORE UPDATE ON public.workspace_classes
  FOR EACH ROW EXECUTE FUNCTION public.nilaibaik_set_updated_at();

-- 5. Izin akses peran aplikasi & Row Level Security (RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_global TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.workspace_classes TO anon, authenticated;

ALTER TABLE public.workspace_global ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_classes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nilaibaik_global_access" ON public.workspace_global;
CREATE POLICY "nilaibaik_global_access"
  ON public.workspace_global
  FOR ALL
  TO anon, authenticated
  USING (id = 'main')
  WITH CHECK (id = 'main');

DROP POLICY IF EXISTS "nilaibaik_classes_access" ON public.workspace_classes;
CREATE POLICY "nilaibaik_classes_access"
  ON public.workspace_classes
  FOR ALL
  TO anon, authenticated
  USING (char_length(id) > 0)
  WITH CHECK (char_length(id) > 0 AND name IS NOT NULL);

-- 6. Aktifkan Supabase Realtime agar perubahan antar-perangkat tampil real-time
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_global;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.workspace_classes;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;
`;

export type SupabaseSyncDisplayTone =
  | 'synced'
  | 'syncing'
  | 'offline'
  | 'error'
  | 'not_configured';

export interface SupabaseSyncDisplayState {
  tone: SupabaseSyncDisplayTone;
  shortLabel: string;
  label: string;
  description: string;
}

export function getSupabaseSyncDisplayState(params: {
  isConfigured: boolean;
  isBrowserOnline: boolean;
  syncStatus: 'loading' | 'syncing' | 'synced' | 'offline' | 'error';
  hasPendingChanges?: boolean;
  revision?: number;
  realtimeConnected?: boolean;
  errorMessage?: string | null;
}): SupabaseSyncDisplayState {
  const revision = params.revision ?? 0;
  if (!params.isConfigured) {
    if (params.syncStatus === 'synced' && !params.errorMessage) {
      return {
        tone: 'offline',
        shortLabel: 'Server Lokal',
        label: 'Database Lokal (Non-Supabase)',
        description:
          'VITE_SUPABASE_ANON_KEY belum dipasang. Aplikasi berjalan memakai server/penyimpanan lokal.',
      };
    }
    return {
      tone: 'not_configured',
      shortLabel: 'Anon Key Kosong',
      label: 'Supabase Anon Key Belum Terpasang',
      description:
        params.errorMessage ||
        'VITE_SUPABASE_ANON_KEY belum terpasang di environment build (mis. Netlify Environment Variables / AI Studio Secrets). Data tersimpan lokal.',
    };
  }

  if (!params.isBrowserOnline) {
    return {
      tone: 'offline',
      shortLabel: 'Offline · Lokal',
      label: 'Koneksi Terputus (Mode Lokal)',
      description:
        'Perangkat sedang offline. Perubahan disimpan sementara di perangkat dan akan disinkronkan saat online.',
    };
  }

  if (params.syncStatus === 'loading') {
    return {
      tone: 'syncing',
      shortLabel: 'Memuat Cloud...',
      label: 'Memuat Database Supabase...',
      description: 'Mengambil data kelas dan pengaturan terbaru dari Supabase.',
    };
  }

  if (params.syncStatus === 'syncing' || params.hasPendingChanges) {
    return {
      tone: 'syncing',
      shortLabel: 'Menyinkronkan...',
      label: 'Menyinkronkan ke Supabase...',
      description: 'Menyimpan perubahan terbaru ke cloud Supabase.',
    };
  }

  if (params.syncStatus === 'error') {
    return {
      tone: 'error',
      shortLabel: 'Gagal Sinkron',
      label: 'Sinkronisasi Supabase Bermasalah',
      description:
        params.errorMessage ||
        'Gagal menyinkronkan ke Supabase. Perubahan aman di cache perangkat.',
    };
  }

  if (params.syncStatus === 'offline') {
    return {
      tone: 'offline',
      shortLabel: 'Mode Lokal',
      label: 'Mode Offline (Cache Lokal)',
      description:
        params.errorMessage ||
        'Tidak dapat menjangkau Supabase. Data tersimpan di perangkat.',
    };
  }

  return {
    tone: 'synced',
    shortLabel: revision > 0 ? `Cloud · #${revision}` : 'Cloud Tersinkron',
    label: params.realtimeConnected
      ? 'Supabase · Realtime Aktif'
      : 'Supabase · Tersinkron',
    description: params.realtimeConnected
      ? 'Penyimpanan cloud terhubung secara real-time untuk seluruh admin & guru.'
      : 'Seluruh perubahan terbaru sudah tersimpan di cloud Supabase.',
  };
}

function parseNumericRevision(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function sanitizeRaporTemplates(raw: unknown): RaporTemplateStore {
  if (!raw || typeof raw !== 'object') {
    return {
      activeTemplateId: PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI.id,
      customTemplates: [],
    };
  }
  const obj = raw as Partial<RaporTemplateStore>;
  const customTemplates = Array.isArray(obj.customTemplates)
    ? obj.customTemplates.map((t) =>
        normalizeRaporTemplate(t as unknown as Record<string, unknown>)
      )
    : [];
  return {
    activeTemplateId:
      typeof obj.activeTemplateId === 'string' && obj.activeTemplateId
        ? obj.activeTemplateId
        : PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI.id,
    customTemplates,
  };
}

function sanitizeSchoolIdentity(raw: unknown): SchoolIdentity {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSchoolIdentity();
  }
  return {
    ...createDefaultSchoolIdentity(),
    ...(raw as Partial<SchoolIdentity>),
  };
}

function sanitizeMainDriveSource(raw: unknown): MainDriveDatabaseRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<MainDriveDatabaseRef>;
  if (typeof candidate.fileId !== 'string' || !candidate.fileId.trim()) {
    return null;
  }
  return candidate as MainDriveDatabaseRef;
}

export function rowsToCentralSnapshot(
  globalRow: Partial<SupabaseGlobalRow> | null | undefined,
  classRows: Partial<SupabaseClassRow>[] | null | undefined
): CentralWorkspaceSnapshot {
  const empty = createEmptyCentralWorkspaceSnapshot();

  const rawBundles: ClassBundle[] = [];
  let maxClassRevision = 0;
  let latestClassUpdatedAt = '';

  for (const row of classRows ?? []) {
    if (!row || !row.bundle || typeof row.bundle !== 'object') continue;
    const bundle = row.bundle as ClassBundle;
    if (!bundle?.meta?.id) continue;
    rawBundles.push(bundle);
    maxClassRevision = Math.max(maxClassRevision, parseNumericRevision(row.revision, 0));
    if (typeof row.updated_at === 'string' && row.updated_at > latestClassUpdatedAt) {
      latestClassUpdatedAt = row.updated_at;
    }
  }

  const { cleaned } = stripSampleClasses(rawBundles);
  const teacherAccounts = Array.isArray(globalRow?.teacher_accounts)
    ? (globalRow.teacher_accounts as TeacherAccount[])
    : [];
  const syncedClasses = syncAssignedTeachersAcrossClasses(cleaned, teacherAccounts);
  const validIds = new Set(syncedClasses.map((c) => c.meta.id));

  const rawActiveId =
    typeof globalRow?.active_class_id === 'string' ? globalRow.active_class_id : '';
  const activeClassId = validIds.has(rawActiveId)
    ? rawActiveId
    : syncedClasses[0]?.meta.id ?? '';

  const globalRevision = parseNumericRevision(globalRow?.revision, 0);
  const revision = Math.max(globalRevision, maxClassRevision);
  const updatedAt =
    (typeof globalRow?.updated_at === 'string' && globalRow.updated_at) ||
    latestClassUpdatedAt ||
    empty.updatedAt;

  return {
    revision,
    updatedAt,
    activeClassId,
    classes: syncedClasses,
    raporTemplates: sanitizeRaporTemplates(globalRow?.rapor_templates),
    teacherAccounts,
    globalSchoolIdentity: sanitizeSchoolIdentity(globalRow?.global_school_identity),
    mainDriveSource: sanitizeMainDriveSource(globalRow?.main_drive_source),
  };
}

export function buildSupabaseClassRow(
  cls: ClassBundle,
  revision: number,
  updatedAt = new Date().toISOString()
): SupabaseClassRow {
  return {
    id: cls.meta.id,
    name: String(cls.meta.name || 'Kelas').slice(0, 120),
    phase: cls.meta.phase || 'Fase C',
    bundle: cls,
    revision,
    updated_at: updatedAt,
  };
}

export function buildSupabaseGlobalRow(
  snapshot: Pick<
    CentralWorkspaceSnapshot,
    | 'revision'
    | 'activeClassId'
    | 'raporTemplates'
    | 'teacherAccounts'
    | 'globalSchoolIdentity'
    | 'mainDriveSource'
    | 'updatedAt'
  >
): SupabaseGlobalRow {
  return {
    id: SUPABASE_GLOBAL_ROW_ID,
    revision: snapshot.revision,
    active_class_id: snapshot.activeClassId || '',
    rapor_templates: snapshot.raporTemplates,
    teacher_accounts: snapshot.teacherAccounts,
    global_school_identity: snapshot.globalSchoolIdentity,
    main_drive_source: snapshot.mainDriveSource ?? null,
    updated_at: snapshot.updatedAt || new Date().toISOString(),
  };
}

export function classifySupabaseError(err: unknown): {
  category: SupabaseErrorCategory;
  message: string;
} {
  const errObj =
    err && typeof err === 'object' ? (err as Record<string, unknown>) : {};
  const code = typeof errObj.code === 'string' ? errObj.code : '';
  const status = typeof errObj.status === 'number' ? errObj.status : 0;
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof errObj.message === 'string'
      ? errObj.message
      : String(err ?? '');
  const lower = rawMessage.toLowerCase();

  if (
    code === '42P01' ||
    code === 'PGRST205' ||
    lower.includes('could not find the table') ||
    lower.includes('does not exist')
  ) {
    return {
      category: 'missing_tables',
      message:
        'Tabel Supabase (workspace_global / workspace_classes) belum dibuat. Jalankan skrip SQL Setup di Supabase SQL Editor.',
    };
  }

  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return {
      category: 'rls_denied',
      message:
        'Akses ke tabel Supabase ditolak oleh kebijakan RLS/izin. Jalankan ulang bagian GRANT & POLICY pada skrip SQL Setup.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('invalid api key') ||
    lower.includes('jwt') ||
    lower.includes('apikey')
  ) {
    return {
      category: 'invalid_key',
      message:
        'VITE_SUPABASE_ANON_KEY tidak valid atau belum sesuai dengan proyek Supabase.',
    };
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network')
  ) {
    return {
      category: 'network',
      message: 'Gagal menjangkau server Supabase. Periksa koneksi internet Anda.',
    };
  }

  return {
    category: 'unknown',
    message: rawMessage || 'Terjadi kendala saat menghubungi database Supabase.',
  };
}
