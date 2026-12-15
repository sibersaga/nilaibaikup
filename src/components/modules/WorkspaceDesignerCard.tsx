import { useState } from 'react';
import {
  LayoutGrid,
  Lock,
  PanelTop,
  RotateCcw,
  Sidebar as SidebarIcon,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AppModuleId,
  ChromeWidgetKey,
  DashboardWidgetKey,
  WorkspaceLayoutConfig,
} from '../../types/nilai';
import {
  CHROME_WIDGET_META,
  CUSTOMIZABLE_NAV_GROUPS,
  DASHBOARD_WIDGET_META,
  DEFAULT_WORKSPACE_LAYOUT_CONFIG,
  isModuleVisible,
  sanitizeWorkspaceLayoutConfig,
  WORKSPACE_LAYOUT_PRESETS,
} from '../../utils/layoutConfig';

interface WorkspaceDesignerCardProps {
  layoutConfig: WorkspaceLayoutConfig;
  onChangeLayoutConfig: (next: WorkspaceLayoutConfig) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

type DesignerTab = 'modules' | 'dashboard' | 'chrome';

function ToggleSwitch({
  checked,
  disabled = false,
  label,
  onToggle,
}: {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 dark:focus:ring-offset-[#111A2E] ${
        disabled
          ? 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-70'
          : checked
          ? 'bg-blue-700 dark:bg-blue-600 border-blue-700 dark:border-blue-500 cursor-pointer'
          : 'bg-slate-300 dark:bg-slate-700 border-slate-300 dark:border-slate-600 cursor-pointer'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function WorkspaceDesignerCard({
  layoutConfig,
  onChangeLayoutConfig,
  onNotify,
}: WorkspaceDesignerCardProps) {
  const [activeTab, setActiveTab] = useState<DesignerTab>('modules');

  const customizableModules = CUSTOMIZABLE_NAV_GROUPS.flatMap((g) => g.modules).filter(
    (m) => !m.locked
  );
  const visibleModulesCount = customizableModules.filter((m) =>
    isModuleVisible(layoutConfig, m.id)
  ).length;
  const visibleDashboardCount = DASHBOARD_WIDGET_META.filter(
    (w) => layoutConfig.dashboardWidgets[w.key]
  ).length;
  const visibleChromeCount = CHROME_WIDGET_META.filter(
    (w) => layoutConfig.chromeWidgets[w.key]
  ).length;

  const handleToggleModule = (moduleId: AppModuleId) => {
    const currentlyVisible = isModuleVisible(layoutConfig, moduleId);
    const nextHidden = currentlyVisible
      ? [...layoutConfig.hiddenModules, moduleId]
      : layoutConfig.hiddenModules.filter((id) => id !== moduleId);
    onChangeLayoutConfig(
      sanitizeWorkspaceLayoutConfig({
        ...layoutConfig,
        hiddenModules: nextHidden,
        activePresetId: undefined,
      })
    );
  };

  const handleToggleDashboardWidget = (key: DashboardWidgetKey) => {
    onChangeLayoutConfig(
      sanitizeWorkspaceLayoutConfig({
        ...layoutConfig,
        dashboardWidgets: {
          ...layoutConfig.dashboardWidgets,
          [key]: !layoutConfig.dashboardWidgets[key],
        },
        activePresetId: undefined,
      })
    );
  };

  const handleToggleChromeWidget = (key: ChromeWidgetKey) => {
    onChangeLayoutConfig(
      sanitizeWorkspaceLayoutConfig({
        ...layoutConfig,
        chromeWidgets: {
          ...layoutConfig.chromeWidgets,
          [key]: !layoutConfig.chromeWidgets[key],
        },
        activePresetId: undefined,
      })
    );
  };

  const handleApplyPreset = (presetId: 'all' | 'grading_focus' | 'teaching_mode') => {
    const preset = WORKSPACE_LAYOUT_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onChangeLayoutConfig(sanitizeWorkspaceLayoutConfig(preset.config));
    onNotify('success', `Tata letak lembar kerja "${preset.label}" diterapkan.`);
  };

  const handleResetDefault = () => {
    onChangeLayoutConfig(sanitizeWorkspaceLayoutConfig(DEFAULT_WORKSPACE_LAYOUT_CONFIG));
    onNotify('info', 'Semua modul sidebar dan widget layar utama dikembalikan tampil.');
  };

  return (
    <section className="bg-white dark:bg-[#111A2E] rounded-2xl border border-slate-200/85 dark:border-slate-800 p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Desain Lembar Kerja (Show / Hide Tools &amp; Fitur)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl leading-relaxed">
              Atur modul sidebar, kartu Dashboard utama, dan elemen bilah atas sesuai kebutuhan kerja Anda. Pengaturan ini langsung diterapkan dan tersimpan khusus pada perangkat ini.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
            {visibleModulesCount}/{customizableModules.length} modul ·{' '}
            {visibleDashboardCount}/{DASHBOARD_WIDGET_META.length} widget
          </span>
          <button
            type="button"
            onClick={handleResetDefault}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Tampilkan Semua
          </button>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Preset Cepat Lembar Kerja
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {WORKSPACE_LAYOUT_PRESETS.map((preset) => {
            const isSelected = layoutConfig.activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset.id)}
                className={`text-left rounded-xl border p-3.5 transition-colors space-y-1 ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#17223B] hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {preset.label}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 w-fit">
        {[
          {
            id: 'modules' as DesignerTab,
            label: `Modul Sidebar (${visibleModulesCount}/${customizableModules.length})`,
            icon: SidebarIcon,
          },
          {
            id: 'dashboard' as DesignerTab,
            label: `Widget Dashboard (${visibleDashboardCount}/${DASHBOARD_WIDGET_META.length})`,
            icon: LayoutGrid,
          },
          {
            id: 'chrome' as DesignerTab,
            label: `Bilah Atas & Pintasan (${visibleChromeCount}/${CHROME_WIDGET_META.length})`,
            icon: PanelTop,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-[#111A2E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Sidebar Modules */}
      {activeTab === 'modules' && (
        <div className="space-y-4">
          {CUSTOMIZABLE_NAV_GROUPS.map((group) => (
            <div key={group.id} className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {group.label}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {group.modules.map((mod) => {
                  const visible = isModuleVisible(layoutConfig, mod.id);
                  return (
                    <div
                      key={mod.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#17223B] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                          <span className="truncate">{mod.label}</span>
                          {mod.locked && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                              <Lock className="w-3 h-3" />
                              Selalu Tampil
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {mod.description}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={visible}
                        disabled={Boolean(mod.locked)}
                        label={`Tampilkan modul ${mod.label}`}
                        onToggle={() => handleToggleModule(mod.id)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Dashboard Widgets */}
      {activeTab === 'dashboard' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Pilih kartu informasi yang ditampilkan pada layar utama Dashboard.
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onChangeLayoutConfig(
                    sanitizeWorkspaceLayoutConfig({
                      ...layoutConfig,
                      dashboardWidgets: {
                        ...DEFAULT_WORKSPACE_LAYOUT_CONFIG.dashboardWidgets,
                      },
                      activePresetId: undefined,
                    })
                  )
                }
                className="font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Aktifkan Semua Widget
              </button>
              <button
                type="button"
                onClick={() =>
                  onChangeLayoutConfig(
                    sanitizeWorkspaceLayoutConfig({
                      ...layoutConfig,
                      dashboardWidgets: {
                        classHero: false,
                        subjectDistribution: false,
                        studentMasteryTable: false,
                        masteryTrendCard: false,
                        classProgressRings: false,
                        rombelSummaryCard: false,
                        quickToolsCard: false,
                        academicRemindersCard: false,
                      },
                      activePresetId: undefined,
                    })
                  )
                }
                className="font-semibold text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
              >
                Sembunyikan Semua
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {DASHBOARD_WIDGET_META.map((widget) => {
              const checked = layoutConfig.dashboardWidgets[widget.key];
              return (
                <div
                  key={widget.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#17223B] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {widget.label}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {widget.description}
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={checked}
                    label={`Tampilkan widget ${widget.label}`}
                    onToggle={() => handleToggleDashboardWidget(widget.key)}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Chrome Widgets */}
      {activeTab === 'chrome' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {CHROME_WIDGET_META.map((widget) => {
            const checked = layoutConfig.chromeWidgets[widget.key];
            return (
              <div
                key={widget.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-[#F8FAFC] dark:bg-[#17223B] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {widget.label}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {widget.description}
                  </p>
                </div>
                <ToggleSwitch
                  checked={checked}
                  label={`Tampilkan elemen ${widget.label}`}
                  onToggle={() => handleToggleChromeWidget(widget.key)}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
