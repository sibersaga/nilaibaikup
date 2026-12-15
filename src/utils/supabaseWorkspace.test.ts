import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyClassBundle } from '../data/seedData';
import {
  buildSupabaseClassRow,
  buildSupabaseGlobalRow,
  classifySupabaseError,
  DEFAULT_SUPABASE_URL,
  getSupabaseSyncDisplayState,
  normalizeSupabaseProjectUrl,
  rowsToCentralSnapshot,
  SUPABASE_GLOBAL_ROW_ID,
  SUPABASE_SCHEMA_SQL,
} from './supabaseWorkspace';

test('rowsToCentralSnapshot reconstructs snapshot from workspace_global and workspace_classes rows while stripping sample classes', () => {
  const sample = createEmptyClassBundle({ id: 'kelas_5a_contoh', name: 'Kelas V-A Contoh' });
  const real1 = createEmptyClassBundle({ id: 'kls_1a', name: 'Kelas 1A' });
  const real2 = createEmptyClassBundle({ id: 'kls_5a', name: 'Kelas 5A' });

  const snapshot = rowsToCentralSnapshot(
    {
      id: SUPABASE_GLOBAL_ROW_ID,
      revision: 7,
      active_class_id: 'kls_5a',
      rapor_templates: { activeTemplateId: 'kurmer_resmi_2hal', customTemplates: [] },
      teacher_accounts: [],
      global_school_identity: {
        schoolName: 'SDN Harapan',
        npsn: '12345678',
        address: 'Jl. Merdeka',
        academicYear: '2026/2027',
        semester: '1',
        principalName: 'Kepala Sekolah',
        principalNip: '1980',
      },
      main_drive_source: null,
      updated_at: '2026-12-15T04:00:00.000Z',
    },
    [
      buildSupabaseClassRow(sample, 1),
      buildSupabaseClassRow(real1, 5),
      buildSupabaseClassRow(real2, 7),
    ]
  );

  assert.equal(snapshot.revision, 7);
  assert.equal(snapshot.classes.length, 2);
  assert.equal(snapshot.activeClassId, 'kls_5a');
  assert.equal(snapshot.globalSchoolIdentity.schoolName, 'SDN Harapan');
  assert.ok(!snapshot.classes.some((c) => c.meta.id === 'kelas_5a_contoh'));
});

test('buildSupabaseClassRow and buildSupabaseGlobalRow produce clean table payloads', () => {
  const cls = createEmptyClassBundle({ id: 'kls_3b', name: 'Kelas 3B', phase: 'Fase B' });
  const classRow = buildSupabaseClassRow(cls, 4, '2026-12-15T05:00:00.000Z');
  assert.equal(classRow.id, 'kls_3b');
  assert.equal(classRow.name, 'Kelas 3B');
  assert.equal(classRow.phase, 'Fase B');
  assert.equal(classRow.revision, 4);

  const globalRow = buildSupabaseGlobalRow({
    revision: 4,
    activeClassId: 'kls_3b',
    raporTemplates: { activeTemplateId: 'kurmer_resmi_2hal', customTemplates: [] },
    teacherAccounts: [],
    globalSchoolIdentity: cls.meta.schoolIdentity,
    mainDriveSource: null,
    updatedAt: '2026-12-15T05:00:00.000Z',
  });
  assert.equal(globalRow.id, 'main');
  assert.equal(globalRow.revision, 4);
  assert.equal(globalRow.active_class_id, 'kls_3b');
});

test('classifySupabaseError categorizes missing tables, RLS denial, and invalid API keys', () => {
  assert.equal(
    classifySupabaseError({ code: 'PGRST205', message: 'Could not find the table public.workspace_global' }).category,
    'missing_tables'
  );
  assert.equal(
    classifySupabaseError({ code: '42501', message: 'new row violates row-level security policy' }).category,
    'rls_denied'
  );
  assert.equal(
    classifySupabaseError({ status: 401, message: 'Invalid API key' }).category,
    'invalid_key'
  );
  assert.ok(SUPABASE_SCHEMA_SQL.includes('CREATE TABLE IF NOT EXISTS public.workspace_classes'));
  assert.ok(SUPABASE_SCHEMA_SQL.includes('CREATE TABLE IF NOT EXISTS public.workspace_global'));
});

test('normalizeSupabaseProjectUrl strips /rest/v1/ paths and preserves clean origin', () => {
  assert.equal(
    normalizeSupabaseProjectUrl('https://adlfdmozthbudhoxqgmg.supabase.co/rest/v1/'),
    DEFAULT_SUPABASE_URL
  );
  assert.equal(
    normalizeSupabaseProjectUrl('https://adlfdmozthbudhoxqgmg.supabase.co/'),
    DEFAULT_SUPABASE_URL
  );
  assert.equal(normalizeSupabaseProjectUrl(''), DEFAULT_SUPABASE_URL);
});

test('getSupabaseSyncDisplayState reports accurate real-time states for top bar indicator', () => {
  const missingKey = getSupabaseSyncDisplayState({
    isConfigured: false,
    isBrowserOnline: true,
    syncStatus: 'offline',
    errorMessage: 'VITE_SUPABASE_ANON_KEY belum terpasang.',
  });
  assert.equal(missingKey.tone, 'not_configured');
  assert.equal(missingKey.shortLabel, 'Anon Key Kosong');

  const pendingSync = getSupabaseSyncDisplayState({
    isConfigured: true,
    isBrowserOnline: true,
    syncStatus: 'synced',
    hasPendingChanges: true,
    revision: 12,
  });
  assert.equal(pendingSync.tone, 'syncing');

  const realtimeSynced = getSupabaseSyncDisplayState({
    isConfigured: true,
    isBrowserOnline: true,
    syncStatus: 'synced',
    hasPendingChanges: false,
    revision: 12,
    realtimeConnected: true,
  });
  assert.equal(realtimeSynced.tone, 'synced');
  assert.equal(realtimeSynced.shortLabel, 'Cloud · #12');
  assert.ok(realtimeSynced.label.includes('Realtime'));

  const offlineState = getSupabaseSyncDisplayState({
    isConfigured: true,
    isBrowserOnline: false,
    syncStatus: 'synced',
    revision: 12,
  });
  assert.equal(offlineState.tone, 'offline');
});
