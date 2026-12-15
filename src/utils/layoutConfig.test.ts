import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKSPACE_LAYOUT_CONFIG,
  getFirstVisibleModule,
  isModuleVisible,
  sanitizeWorkspaceLayoutConfig,
  WORKSPACE_LAYOUT_PRESETS,
} from './layoutConfig';

test('sanitizeWorkspaceLayoutConfig keeps settings and admin locked visible', () => {
  const sanitized = sanitizeWorkspaceLayoutConfig({
    hiddenModules: ['settings', 'admin', 'groups', 'timer'],
    dashboardWidgets: {
      ...DEFAULT_WORKSPACE_LAYOUT_CONFIG.dashboardWidgets,
      quickToolsCard: false,
    },
  });

  assert.equal(isModuleVisible(sanitized, 'settings'), true);
  assert.equal(isModuleVisible(sanitized, 'admin'), true);
  assert.equal(isModuleVisible(sanitized, 'groups'), false);
  assert.equal(isModuleVisible(sanitized, 'timer'), false);
  assert.equal(sanitized.dashboardWidgets.quickToolsCard, false);
  assert.equal(sanitized.dashboardWidgets.classHero, true);
});

test('getFirstVisibleModule falls back to next visible module when dashboard is hidden', () => {
  const cfg = sanitizeWorkspaceLayoutConfig({
    hiddenModules: ['dashboard', 'students'],
  });
  assert.equal(getFirstVisibleModule(cfg, false), 'subjects');

  const allHidden = sanitizeWorkspaceLayoutConfig({
    hiddenModules: [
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
    ],
  });
  assert.equal(getFirstVisibleModule(allHidden, false), 'settings');
});

test('presets remain valid and preserve essential settings access', () => {
  for (const preset of WORKSPACE_LAYOUT_PRESETS) {
    const clean = sanitizeWorkspaceLayoutConfig(preset.config);
    assert.equal(isModuleVisible(clean, 'settings'), true);
    assert.equal(isModuleVisible(clean, 'admin'), true);
  }
});
