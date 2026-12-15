import type {
  AppModuleId,
  ChromeWidgetKey,
  DashboardWidgetKey,
  WorkspaceLayoutConfig,
} from '../types/nilai';

export const WORKSPACE_LAYOUT_STORAGE_KEY = 'nilaibaik_workspace_layout_v1';

export const LOCKED_VISIBLE_MODULES: ReadonlySet<AppModuleId> = new Set([
  'settings',
  'admin',
]);

export const CUSTOMIZABLE_NAV_GROUPS: {
  id: string;
  label: string;
  modules: { id: AppModuleId; label: string; description: string; locked?: boolean }[];
}[] = [
  {
    id: 'overview',
    label: 'Ringkasan',
    modules: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        description: 'Ringkasan nilai, grafik mapel, dan akses cepat kelas',
      },
    ],
  },
  {
    id: 'master',
    label: 'Data Kelas',
    modules: [
      {
        id: 'students',
        label: 'Data Siswa',
        description: 'Daftar murid, NIS/NISN, impor Excel, dan catatan wali',
      },
      {
        id: 'subjects',
        label: 'Mata Pelajaran',
        description: 'Daftar mapel, KKTP, dan Tujuan Pembelajaran (TP)',
      },
      {
        id: 'attendance',
        label: 'Absensi & Karakter',
        description: 'Rekap kehadiran bulanan dan dimensi P5 murid',
      },
    ],
  },
  {
    id: 'grading',
    label: 'Penilaian & Rapor',
    modules: [
      {
        id: 'grades',
        label: 'Pengolahan Nilai',
        description: 'Input NH, ASTS, ASAS, dan sinkron Google Sheets',
      },
      {
        id: 'katrol',
        label: 'Katrol Nilai Cerdas',
        description: 'Penyesuaian nilai akhir dan katrol kolom otomatis',
      },
      {
        id: 'erapor',
        label: 'Deskripsi e-Rapor',
        description: 'Penyusunan deskripsi capaian kompetensi per siswa',
      },
      {
        id: 'analysis',
        label: 'Analisis & Remedial',
        description: 'Daftar siswa remedial, grafik distribusi, dan analisis butir',
      },
      {
        id: 'reports',
        label: 'Rekap & Rapor Siswa',
        description: 'Leger nilai multi-sheet, cetak rapor A4, dan slip ASTS',
      },
    ],
  },
  {
    id: 'classroom',
    label: 'Alat Mengajar',
    modules: [
      {
        id: 'groups',
        label: 'Pembagian Kelompok',
        description: 'Acak kelompok belajar siswa seimbang atau manual',
      },
      {
        id: 'turns',
        label: 'Pengundi Giliran',
        description: 'Pengundian giliran presentasi atau tanya jawab kelas',
      },
      {
        id: 'timer',
        label: 'Timer & Stopwatch',
        description: 'Penghitung waktu ujian, diskusi, dan presentasi',
      },
      {
        id: 'kisikisi',
        label: 'Kisi-Kisi & Soal',
        description: 'Penyusunan kisi-kisi asesmen dan bank soal kelas',
      },
      {
        id: 'assistant',
        label: 'Asisten AI & Pesan',
        description: 'Asisten konsultasi kurikulum & pesan wali murid',
      },
    ],
  },
  {
    id: 'system',
    label: 'Sistem',
    modules: [
      {
        id: 'settings',
        label: 'Pengaturan & Database',
        description: 'Selalu tampil agar tampilan & database tetap dapat diatur',
        locked: true,
      },
    ],
  },
];

export const DASHBOARD_WIDGET_META: {
  key: DashboardWidgetKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'classHero',
    label: 'Ringkasan Kelas & Rata-rata',
    description: 'Kartu identitas rombel, tombol cepat penilaian, dan rata-rata kelas',
  },
  {
    key: 'subjectDistribution',
    label: 'Distribusi Nilai per Mapel',
    description: 'Grafik rata-rata dan progres ketuntasan terhadap KKTP tiap mapel',
  },
  {
    key: 'studentMasteryTable',
    label: 'Pantauan Ketuntasan Siswa',
    description: 'Tabel ringkas siswa prioritas remedial, kehadiran, dan rata-rata',
  },
  {
    key: 'masteryTrendCard',
    label: 'Ketuntasan Belajar & Kurva',
    description: 'Persentase siswa tuntas seluruh KKTP beserta grafik kurva mapel',
  },
  {
    key: 'classProgressRings',
    label: 'Progres Kelas (3 Lingkaran)',
    description: 'Indikator lingkaran Tuntas KKTP, Kelengkapan Nilai, dan Tanpa Alpa',
  },
  {
    key: 'rombelSummaryCard',
    label: 'Kartu Ringkasan Rombel',
    description: 'Kartu kontras gelap berisi jumlah siswa (L/P) dan jumlah mapel',
  },
  {
    key: 'quickToolsCard',
    label: 'Akses Cepat Alat Kelas',
    description: 'Grid 2x2 ke Kelompok, Undi Giliran, Timer Kelas, dan Rapor',
  },
  {
    key: 'academicRemindersCard',
    label: 'Agenda Akademik Mendatang',
    description: 'Daftar pengingat jadwal ASTS, ASAS, remedial, dan pembagian rapor',
  },
];

export const CHROME_WIDGET_META: {
  key: ChromeWidgetKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'topBarClockCalendar',
    label: 'Jam Digital & Kalender (Bilah Atas)',
    description: 'Tombol jam dan kalender interaktif di bagian tengah bilah atas',
  },
  {
    key: 'topBarThemeToggle',
    label: 'Tombol Tema Terang/Gelap (Bilah Atas)',
    description: 'Tombol cepat ganti mode terang/gelap di sudut kanan atas',
  },
  {
    key: 'topBarDriveStatus',
    label: 'Status Google Drive (Bilah Atas)',
    description: 'Indikator status koneksi & cadangan otomatis Google Drive di bilah atas',
  },
  {
    key: 'sidebarAiPromoCard',
    label: 'Kartu Pintasan Asisten AI (Sidebar)',
    description: 'Kartu akses cepat Asisten AI Guru di bagian bawah sidebar',
  },
];

export const DEFAULT_WORKSPACE_LAYOUT_CONFIG: WorkspaceLayoutConfig = {
  version: 1,
  hiddenModules: [],
  dashboardWidgets: {
    classHero: true,
    subjectDistribution: true,
    studentMasteryTable: true,
    masteryTrendCard: true,
    classProgressRings: true,
    rombelSummaryCard: true,
    quickToolsCard: true,
    academicRemindersCard: true,
  },
  chromeWidgets: {
    sidebarAiPromoCard: true,
    topBarClockCalendar: true,
    topBarThemeToggle: true,
    topBarDriveStatus: true,
  },
  activePresetId: 'all',
};

export interface WorkspaceLayoutPreset {
  id: 'all' | 'grading_focus' | 'teaching_mode';
  label: string;
  description: string;
  config: WorkspaceLayoutConfig;
}

export const WORKSPACE_LAYOUT_PRESETS: WorkspaceLayoutPreset[] = [
  {
    id: 'all',
    label: 'Tampilkan Semua',
    description: 'Menampilkan seluruh modul sidebar, kartu dashboard, dan alat mengajar.',
    config: DEFAULT_WORKSPACE_LAYOUT_CONFIG,
  },
  {
    id: 'grading_focus',
    label: 'Fokus Penilaian & Rapor',
    description: 'Menyembunyikan alat mengajar harian agar fokus pada nilai, katrol, dan e-Rapor.',
    config: {
      version: 1,
      hiddenModules: ['groups', 'turns', 'timer', 'kisikisi', 'assistant'],
      dashboardWidgets: {
        classHero: true,
        subjectDistribution: true,
        studentMasteryTable: true,
        masteryTrendCard: true,
        classProgressRings: true,
        rombelSummaryCard: false,
        quickToolsCard: false,
        academicRemindersCard: true,
      },
      chromeWidgets: {
        sidebarAiPromoCard: false,
        topBarClockCalendar: true,
        topBarThemeToggle: true,
        topBarDriveStatus: true,
      },
      activePresetId: 'grading_focus',
    },
  },
  {
    id: 'teaching_mode',
    label: 'Mode Mengajar Harian',
    description: 'Menonjolkan absensi dan alat ajar kelas serta menyembunyikan modul rapor akhir.',
    config: {
      version: 1,
      hiddenModules: ['katrol', 'erapor', 'analysis', 'reports'],
      dashboardWidgets: {
        classHero: true,
        subjectDistribution: false,
        studentMasteryTable: false,
        masteryTrendCard: false,
        classProgressRings: true,
        rombelSummaryCard: true,
        quickToolsCard: true,
        academicRemindersCard: true,
      },
      chromeWidgets: {
        sidebarAiPromoCard: true,
        topBarClockCalendar: true,
        topBarThemeToggle: true,
        topBarDriveStatus: true,
      },
      activePresetId: 'teaching_mode',
    },
  },
];

const VALID_CUSTOMIZABLE_MODULE_IDS = new Set<AppModuleId>(
  CUSTOMIZABLE_NAV_GROUPS.flatMap((g) => g.modules.map((m) => m.id)).filter(
    (id) => !LOCKED_VISIBLE_MODULES.has(id)
  )
);

export function sanitizeWorkspaceLayoutConfig(
  raw: Partial<WorkspaceLayoutConfig> | null | undefined
): WorkspaceLayoutConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_WORKSPACE_LAYOUT_CONFIG,
      hiddenModules: [...DEFAULT_WORKSPACE_LAYOUT_CONFIG.hiddenModules],
      dashboardWidgets: { ...DEFAULT_WORKSPACE_LAYOUT_CONFIG.dashboardWidgets },
      chromeWidgets: { ...DEFAULT_WORKSPACE_LAYOUT_CONFIG.chromeWidgets },
    };
  }

  const hiddenSet = new Set<AppModuleId>();
  if (Array.isArray(raw.hiddenModules)) {
    for (const id of raw.hiddenModules) {
      if (VALID_CUSTOMIZABLE_MODULE_IDS.has(id)) {
        hiddenSet.add(id);
      }
    }
  }

  return {
    version: 1,
    hiddenModules: Array.from(hiddenSet),
    dashboardWidgets: {
      ...DEFAULT_WORKSPACE_LAYOUT_CONFIG.dashboardWidgets,
      ...(raw.dashboardWidgets ?? {}),
    },
    chromeWidgets: {
      ...DEFAULT_WORKSPACE_LAYOUT_CONFIG.chromeWidgets,
      ...(raw.chromeWidgets ?? {}),
    },
    activePresetId: typeof raw.activePresetId === 'string' ? raw.activePresetId : undefined,
  };
}

export function loadWorkspaceLayoutConfig(): WorkspaceLayoutConfig {
  try {
    const raw = window.localStorage.getItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    if (!raw) return sanitizeWorkspaceLayoutConfig(null);
    return sanitizeWorkspaceLayoutConfig(
      JSON.parse(raw) as Partial<WorkspaceLayoutConfig>
    );
  } catch {
    return sanitizeWorkspaceLayoutConfig(null);
  }
}

export function saveWorkspaceLayoutConfig(config: WorkspaceLayoutConfig): void {
  try {
    window.localStorage.setItem(
      WORKSPACE_LAYOUT_STORAGE_KEY,
      JSON.stringify(sanitizeWorkspaceLayoutConfig(config))
    );
  } catch {
    // ignore storage access issues
  }
}

export function isModuleVisible(
  config: WorkspaceLayoutConfig,
  moduleId: AppModuleId
): boolean {
  if (LOCKED_VISIBLE_MODULES.has(moduleId)) return true;
  return !config.hiddenModules.includes(moduleId);
}

const MODULE_PRIORITY_ORDER: AppModuleId[] = [
  'dashboard',
  'students',
  'subjects',
  'attendance',
  'grades',
  'katrol',
  'erapor',
  'analysis',
  'reports',
  'groups',
  'turns',
  'timer',
  'kisikisi',
  'assistant',
  'settings',
];

export function getFirstVisibleModule(
  config: WorkspaceLayoutConfig,
  isAdmin = false
): AppModuleId {
  for (const modId of MODULE_PRIORITY_ORDER) {
    if (isModuleVisible(config, modId)) return modId;
  }
  return isAdmin ? 'admin' : 'settings';
}
