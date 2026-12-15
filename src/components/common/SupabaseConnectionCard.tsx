import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  ExternalLink,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import {
  getSupabaseConfigInfo,
  testSupabaseConnection,
  type SupabaseDiagnosticsResult,
} from '../../services/centralSync';
import { SUPABASE_SCHEMA_SQL } from '../../utils/supabaseWorkspace';

interface SupabaseConnectionCardProps {
  centralSyncStatus?: 'loading' | 'syncing' | 'synced' | 'offline' | 'error';
  centralRevision?: number;
  centralSyncError?: string | null;
  classCount: number;
  isAdmin?: boolean;
  onMigrateLocalToSupabase?: () => Promise<void> | void;
  onReloadCentralDatabase?: () => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export function SupabaseConnectionCard({
  centralSyncStatus = 'synced',
  centralRevision = 0,
  centralSyncError = null,
  classCount,
  isAdmin = false,
  onMigrateLocalToSupabase,
  onReloadCentralDatabase,
  onNotify,
}: SupabaseConnectionCardProps) {
  const config = getSupabaseConfigInfo();
  const [diagnostics, setDiagnostics] = useState<SupabaseDiagnosticsResult | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [showSql, setShowSql] = useState(!config.isConfigured);
  const [copiedSql, setCopiedSql] = useState(false);

  const sqlEditorUrl = `https://supabase.com/dashboard/project/${config.projectRef}/sql/new`;

  const handleRunDiagnostics = async () => {
    setIsTesting(true);
    try {
      const res = await testSupabaseConnection();
      setDiagnostics(res);
      if (res.ok) {
        onNotify('success', res.message);
        if (res.status === 'connected' && onReloadCentralDatabase) {
          await onReloadCentralDatabase();
        }
      } else {
        if (res.status === 'missing_tables' || res.status === 'rls_denied') {
          setShowSql(true);
        }
        onNotify('error', res.message);
      }
    } finally {
      setIsTesting(false);
    }
  };

  const handleMigrate = async () => {
    if (!onMigrateLocalToSupabase) return;
    setIsMigrating(true);
    try {
      await onMigrateLocalToSupabase();
      const res = await testSupabaseConnection();
      setDiagnostics(res);
    } finally {
      setIsMigrating(false);
    }
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopiedSql(true);
      onNotify(
        'success',
        'Skrip SQL Supabase berhasil disalin. Tempel dan jalankan di Supabase SQL Editor.'
      );
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      onNotify(
        'error',
        'Gagal menyalin otomatis. Silakan blok teks skrip SQL di bawah lalu salin manual.'
      );
    }
  };

  const needsSchema =
    diagnostics?.status === 'missing_tables' || diagnostics?.status === 'rls_denied';

  const statusHeadline = !config.isConfigured
    ? 'Menunggu VITE_SUPABASE_ANON_KEY (Secrets / Vercel Environment Variables)'
    : diagnostics
    ? diagnostics.ok
      ? `Terhubung · Revisi #${diagnostics.revision ?? centralRevision} · ${diagnostics.classCount ?? classCount} kelas`
      : diagnostics.message
    : centralSyncStatus === 'error'
    ? centralSyncError || 'Koneksi Supabase perlu verifikasi skema SQL / Anon Key'
    : centralSyncStatus === 'offline'
    ? 'Mode Offline · Cache lokal aktif'
    : centralSyncStatus === 'loading' || centralSyncStatus === 'syncing'
    ? 'Menyinkronkan ke Supabase...'
    : `Terhubung · Revisi #${centralRevision} · ${classCount} kelas`;

  const isHealthy =
    config.isConfigured &&
    (diagnostics ? diagnostics.ok : centralSyncStatus === 'synced');

  return (
    <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isHealthy
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
            }`}
          >
            <Database className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Database Utama Supabase (Tabel Per Kelas &amp; Pengaturan Global)
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
                {config.url}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  isHealthy
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {isHealthy && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                {statusHeadline}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isTesting}
            onClick={() => void handleRunDiagnostics()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            {isTesting ? 'Menguji...' : 'Uji Koneksi Supabase'}
          </button>

          {config.isConfigured && onMigrateLocalToSupabase && (
            <button
              type="button"
              disabled={isMigrating || centralSyncStatus === 'syncing'}
              onClick={() => void handleMigrate()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-800 dark:hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {isMigrating ? 'Memigrasikan...' : 'Migrasi Data ke Supabase'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSql((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-xs font-semibold text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-900/50 whitespace-nowrap shrink-0"
          >
            {showSql ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Tutup Skrip SQL
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Skrip SQL Setup
              </>
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Struktur Penyimpanan</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono text-[11px]">
            workspace_classes + workspace_global
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Kunci Koneksi Klien</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {config.hasAnonKey
              ? 'VITE_SUPABASE_ANON_KEY terpasang'
              : 'VITE_SUPABASE_ANON_KEY belum diisi'}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-[#17223B] border border-slate-200/80 dark:border-slate-800">
          <div className="text-slate-500 dark:text-slate-400">Isolasi Data</div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">
            1 baris per kelas ({classCount} rombel aktif)
          </div>
        </div>
      </div>

      {(!config.isConfigured || needsSchema || showSql) && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#0F172A] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Panduan Setup Supabase &amp; Skrip SQL Siap Salin
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                1) Salin dan jalankan skrip SQL ini 1x di Supabase SQL Editor.{' '}
                2) Tambahkan <span className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</span>{' '}
                (Anon Key proyek <span className="font-mono">{config.projectRef}</span>) pada AI Studio Secrets atau{' '}
                <strong>Vercel → Project Settings → Environment Variables</strong> lalu klik{' '}
                <strong>Redeploy</strong> (karena file <span className="font-mono">.env</span> lokal tidak ikut terunggah ke Git)
                {isAdmin ? ', lalu klik Uji Koneksi Supabase.' : '.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={sqlEditorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Buka SQL Editor
              </a>
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-blue-500 whitespace-nowrap"
              >
                {copiedSql ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Salin Skrip SQL
                  </>
                )}
              </button>
            </div>
          </div>

          <pre className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] p-3 text-[11px] font-mono text-slate-800 dark:text-slate-200 overflow-x-auto max-h-64 leading-relaxed">
            <code>{SUPABASE_SCHEMA_SQL}</code>
          </pre>
        </div>
      )}
    </section>
  );
}
