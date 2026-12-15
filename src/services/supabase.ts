import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  CentralWorkspaceSnapshot,
  CentralWorkspaceVersionInfo,
  ClassBundle,
  MainDriveDatabaseRef,
  RaporTemplateStore,
  SchoolIdentity,
  TeacherAccount,
} from '../types/nilai';
import {
  buildSupabaseClassRow,
  buildSupabaseGlobalRow,
  classifySupabaseError,
  normalizeSupabaseProjectUrl,
  rowsToCentralSnapshot,
  SUPABASE_CLASSES_TABLE,
  SUPABASE_GLOBAL_ROW_ID,
  SUPABASE_GLOBAL_TABLE,
  type SupabaseClassRow,
  type SupabaseErrorCategory,
  type SupabaseGlobalRow,
} from '../utils/supabaseWorkspace';
import {
  mergeCentralWorkspaceState,
  type CentralMergePayload,
} from '../utils/workspaceMerge';

export interface SupabaseConfigInfo {
  url: string;
  projectRef: string;
  hasAnonKey: boolean;
  isConfigured: boolean;
}

export interface SupabaseDiagnosticsResult {
  ok: boolean;
  status: 'connected' | SupabaseErrorCategory;
  url: string;
  classCount?: number;
  revision?: number;
  message: string;
}

function readEnvString(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  if (key === 'VITE_SUPABASE_URL') {
    return (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  }
  return (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
}

export function getSupabaseConfigInfo(): SupabaseConfigInfo {
  const rawUrl = readEnvString('VITE_SUPABASE_URL');
  const url = normalizeSupabaseProjectUrl(rawUrl);
  const anonKey = readEnvString('VITE_SUPABASE_ANON_KEY');
  let projectRef = 'adlfdmozthbudhoxqgmg';
  try {
    const host = new URL(url).hostname;
    projectRef = host.split('.')[0] || projectRef;
  } catch {
    // keep default ref
  }
  return {
    url,
    projectRef,
    hasAnonKey: anonKey.length > 0,
    isConfigured: url.length > 0 && anonKey.length > 0,
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedClientKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const info = getSupabaseConfigInfo();
  const anonKey = readEnvString('VITE_SUPABASE_ANON_KEY');
  if (!info.isConfigured) {
    return null;
  }
  const cacheSignature = `${info.url}|${anonKey}`;
  if (!cachedClient || cachedClientKey !== cacheSignature) {
    cachedClient = createClient(info.url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    cachedClientKey = cacheSignature;
  }
  return cachedClient;
}

function requireSupabaseClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase belum dikonfigurasi: tambahkan VITE_SUPABASE_ANON_KEY di Secrets / Environment Variables.'
    );
  }
  return client;
}

export function subscribeSupabaseWorkspaceChanges(
  onRemoteChange: () => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  const client = getSupabaseClient();
  if (!client) {
    onStatusChange?.(false);
    return () => {};
  }

  const channel = client
    .channel('nilaibaik-workspace-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: SUPABASE_GLOBAL_TABLE },
      () => {
        onRemoteChange();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: SUPABASE_CLASSES_TABLE },
      () => {
        onRemoteChange();
      }
    )
    .subscribe((status) => {
      onStatusChange?.(status === 'SUBSCRIBED');
    });

  return () => {
    onStatusChange?.(false);
    void client.removeChannel(channel);
  };
}

export async function testSupabaseConnection(): Promise<SupabaseDiagnosticsResult> {
  const info = getSupabaseConfigInfo();
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      status: 'not_configured',
      url: info.url,
      message:
        'VITE_SUPABASE_ANON_KEY belum terpasang pada build ini (AI Studio Secrets / Netlify Environment Variables).',
    };
  }

  try {
    const [globalRes, classesRes] = await Promise.all([
      client
        .from(SUPABASE_GLOBAL_TABLE)
        .select('id,revision,updated_at')
        .eq('id', SUPABASE_GLOBAL_ROW_ID)
        .maybeSingle(),
      client
        .from(SUPABASE_CLASSES_TABLE)
        .select('id', { count: 'exact', head: true }),
    ]);

    if (globalRes.error) {
      const classified = classifySupabaseError(globalRes.error);
      return {
        ok: false,
        status: classified.category,
        url: info.url,
        message: classified.message,
      };
    }

    if (classesRes.error) {
      const classified = classifySupabaseError(classesRes.error);
      return {
        ok: false,
        status: classified.category,
        url: info.url,
        message: classified.message,
      };
    }

    const classCount = classesRes.count ?? 0;
    const revision = Number(globalRes.data?.revision ?? 0) || 0;
    return {
      ok: true,
      status: 'connected',
      url: info.url,
      classCount,
      revision,
      message: `Terhubung ke Supabase (${classCount} kelas · Revisi #${revision}).`,
    };
  } catch (err) {
    const classified = classifySupabaseError(err);
    return {
      ok: false,
      status: classified.category,
      url: info.url,
      message: classified.message,
    };
  }
}

export async function fetchWorkspaceFromSupabase(): Promise<CentralWorkspaceSnapshot> {
  const client = requireSupabaseClient();
  const [globalRes, classesRes] = await Promise.all([
    client
      .from(SUPABASE_GLOBAL_TABLE)
      .select('*')
      .eq('id', SUPABASE_GLOBAL_ROW_ID)
      .maybeSingle(),
    client
      .from(SUPABASE_CLASSES_TABLE)
      .select('id,name,phase,bundle,revision,updated_at')
      .order('name', { ascending: true }),
  ]);

  if (globalRes.error) {
    throw new Error(classifySupabaseError(globalRes.error).message);
  }
  if (classesRes.error) {
    throw new Error(classifySupabaseError(classesRes.error).message);
  }

  return rowsToCentralSnapshot(
    globalRes.data as SupabaseGlobalRow | null,
    (classesRes.data ?? []) as SupabaseClassRow[]
  );
}

export async function fetchWorkspaceVersionFromSupabase(): Promise<CentralWorkspaceVersionInfo> {
  const client = requireSupabaseClient();
  const [globalRes, classesRes] = await Promise.all([
    client
      .from(SUPABASE_GLOBAL_TABLE)
      .select('revision,updated_at,main_drive_source')
      .eq('id', SUPABASE_GLOBAL_ROW_ID)
      .maybeSingle(),
    client
      .from(SUPABASE_CLASSES_TABLE)
      .select('id', { count: 'exact', head: true }),
  ]);

  if (globalRes.error) {
    throw new Error(classifySupabaseError(globalRes.error).message);
  }
  if (classesRes.error) {
    throw new Error(classifySupabaseError(classesRes.error).message);
  }

  const row = globalRes.data as Partial<SupabaseGlobalRow> | null;
  const mainDrive =
    row?.main_drive_source &&
    typeof row.main_drive_source === 'object' &&
    typeof (row.main_drive_source as Partial<MainDriveDatabaseRef>).fileId === 'string'
      ? (row.main_drive_source as MainDriveDatabaseRef)
      : null;

  return {
    revision: Number(row?.revision ?? 0) || 0,
    updatedAt: typeof row?.updated_at === 'string' ? row.updated_at : new Date(0).toISOString(),
    classCount: classesRes.count ?? 0,
    mainDriveSource: mainDrive,
  };
}

export async function mergeToSupabaseWorkspace(
  payload: CentralMergePayload
): Promise<CentralWorkspaceSnapshot> {
  const client = requireSupabaseClient();
  const current = await fetchWorkspaceFromSupabase();
  const merged = mergeCentralWorkspaceState(current, payload);

  const prevClassJsonById = new Map<string, string>();
  for (const prevCls of current.classes) {
    if (prevCls?.meta?.id) {
      prevClassJsonById.set(prevCls.meta.id, JSON.stringify(prevCls));
    }
  }

  const changedRows: SupabaseClassRow[] = [];
  for (const nextCls of merged.classes) {
    if (!nextCls?.meta?.id) continue;
    const prevJson = prevClassJsonById.get(nextCls.meta.id);
    if (JSON.stringify(nextCls) !== prevJson) {
      changedRows.push(buildSupabaseClassRow(nextCls, merged.revision, merged.updatedAt));
    }
  }

  if (changedRows.length > 0) {
    const upsertClassesRes = await client
      .from(SUPABASE_CLASSES_TABLE)
      .upsert(changedRows, { onConflict: 'id' });
    if (upsertClassesRes.error) {
      throw new Error(classifySupabaseError(upsertClassesRes.error).message);
    }
  }

  if (
    payload.scopeRole === 'admin' &&
    Array.isArray(payload.deletedClassIds) &&
    payload.deletedClassIds.length > 0
  ) {
    const deleteIds = payload.deletedClassIds.filter(
      (id) => typeof id === 'string' && id.trim().length > 0
    );
    if (deleteIds.length > 0) {
      const delRes = await client
        .from(SUPABASE_CLASSES_TABLE)
        .delete()
        .in('id', deleteIds);
      if (delRes.error) {
        throw new Error(classifySupabaseError(delRes.error).message);
      }
    }
  }

  const globalRow = buildSupabaseGlobalRow(merged);
  const upsertGlobalRes = await client
    .from(SUPABASE_GLOBAL_TABLE)
    .upsert(globalRow, { onConflict: 'id' });
  if (upsertGlobalRes.error) {
    throw new Error(classifySupabaseError(upsertGlobalRes.error).message);
  }

  return merged;
}

export async function replaceMainDatabaseInSupabase(params: {
  classes: ClassBundle[];
  activeClassId?: string;
  raporTemplates?: RaporTemplateStore;
  teacherAccounts?: TeacherAccount[];
  globalSchoolIdentity?: SchoolIdentity;
  mainDriveSource?: MainDriveDatabaseRef | null;
  mergeExisting?: boolean;
}): Promise<CentralWorkspaceSnapshot> {
  if (params.mergeExisting) {
    return mergeToSupabaseWorkspace({
      classes: params.classes,
      activeClassId: params.activeClassId,
      raporTemplates: params.raporTemplates,
      teacherAccounts: params.teacherAccounts,
      globalSchoolIdentity: params.globalSchoolIdentity,
      scopeRole: 'admin',
      mergeMode: 'non_destructive',
      mainDriveSource: params.mainDriveSource,
    });
  }

  const client = requireSupabaseClient();
  const current = await fetchWorkspaceFromSupabase();
  const nowIso = new Date().toISOString();
  const nextRevision = (current.revision ?? 0) + 1;

  const incomingIds = new Set(params.classes.map((c) => c.meta.id).filter(Boolean));
  const idsToDelete = current.classes
    .map((c) => c.meta.id)
    .filter((id) => id && !incomingIds.has(id));

  if (params.classes.length > 0) {
    const classRows = params.classes.map((cls) =>
      buildSupabaseClassRow(cls, nextRevision, nowIso)
    );
    const upsertRes = await client
      .from(SUPABASE_CLASSES_TABLE)
      .upsert(classRows, { onConflict: 'id' });
    if (upsertRes.error) {
      throw new Error(classifySupabaseError(upsertRes.error).message);
    }
  }

  if (idsToDelete.length > 0) {
    const delRes = await client
      .from(SUPABASE_CLASSES_TABLE)
      .delete()
      .in('id', idsToDelete);
    if (delRes.error) {
      throw new Error(classifySupabaseError(delRes.error).message);
    }
  }

  const validIds = new Set(params.classes.map((c) => c.meta.id));
  const resolvedActiveClassId =
    params.activeClassId && validIds.has(params.activeClassId)
      ? params.activeClassId
      : params.classes[0]?.meta.id ?? '';

  const nextSnapshot: CentralWorkspaceSnapshot = {
    revision: nextRevision,
    updatedAt: nowIso,
    activeClassId: resolvedActiveClassId,
    classes: params.classes,
    raporTemplates: params.raporTemplates ?? current.raporTemplates,
    teacherAccounts: params.teacherAccounts ?? [],
    globalSchoolIdentity: params.globalSchoolIdentity ?? current.globalSchoolIdentity,
    mainDriveSource:
      params.mainDriveSource !== undefined
        ? params.mainDriveSource
        : current.mainDriveSource,
  };

  const upsertGlobalRes = await client
    .from(SUPABASE_GLOBAL_TABLE)
    .upsert(buildSupabaseGlobalRow(nextSnapshot), { onConflict: 'id' });
  if (upsertGlobalRes.error) {
    throw new Error(classifySupabaseError(upsertGlobalRes.error).message);
  }

  return nextSnapshot;
}

export async function updateMainDriveConfigInSupabase(
  mainDriveSource: MainDriveDatabaseRef | null
): Promise<CentralWorkspaceSnapshot> {
  const client = requireSupabaseClient();
  const current = await fetchWorkspaceFromSupabase();
  const nowIso = new Date().toISOString();
  const nextSnapshot: CentralWorkspaceSnapshot = {
    ...current,
    revision: (current.revision ?? 0) + 1,
    updatedAt: nowIso,
    mainDriveSource,
  };

  const upsertGlobalRes = await client
    .from(SUPABASE_GLOBAL_TABLE)
    .upsert(buildSupabaseGlobalRow(nextSnapshot), { onConflict: 'id' });
  if (upsertGlobalRes.error) {
    throw new Error(classifySupabaseError(upsertGlobalRes.error).message);
  }

  return nextSnapshot;
}
