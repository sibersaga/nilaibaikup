import assert from 'node:assert/strict';
import test from 'node:test';
import { createEmptyClassBundle } from '../data/seedData';
import type { ClassBundle } from '../types/nilai';
import {
  buildClassBackupFileName,
  buildSingleClassBackupPayload,
  classifyDriveBackupFile,
  findMatchingClassInBackup,
  restoreClassBundleIntoWorkspace,
} from './backupRestore';

function makeClass(id: string, name: string, studentNames: string[], updatedAt: string): ClassBundle {
  const bundle = createEmptyClassBundle({ id, name, phase: 'Fase C', schoolName: 'SDN Uji' });
  bundle.meta.updatedAt = updatedAt;
  bundle.students = studentNames.map((stuName, idx) => ({
    id: `${id}_stu_${idx + 1}`,
    orderIndex: idx,
    nis: String(100 + idx),
    nisn: String(2000 + idx),
    name: stuName,
    gender: idx % 2 === 0 ? 'L' : 'P',
    attendanceByMonth: {},
    p5Dimensions: [],
    positiveTags: [],
    improvementTags: [],
    homeroomNote: '',
  }));
  return bundle;
}

test('buildSingleClassBackupPayload includes only target class without sibling classes', () => {
  const clsA = makeClass('kls_a', 'Kelas 5A', ['Ani', 'Budi'], '2026-01-10T08:00:00.000Z');
  const payload = buildSingleClassBackupPayload(clsA);

  assert.equal(payload.classes.length, 1);
  assert.equal(payload.classes[0].meta.id, 'kls_a');
  assert.equal(payload.activeClassId, 'kls_a');
  assert.equal(payload.teacherAccounts, undefined);
  assert.equal(payload.globalSchoolIdentity, undefined);
  assert.equal(
    buildClassBackupFileName(clsA, '2026-12-14'),
    'NILAIBAIK_Kelas_Kelas_5A_2026-12-14.json'
  );
});

test('restoreClassBundleIntoWorkspace restores older backup over newer broken class without touching sibling classes', () => {
  const sibling1 = makeClass('kls_1', 'Kelas 1A', ['Siti'], '2026-02-01T10:00:00.000Z');
  const currentTarget = makeClass('kls_5a', 'Kelas 5A', ['Siswa Salah'], '2026-02-10T10:00:00.000Z');
  currentTarget.scores = {
    mat: {
      subjectId: 'mat',
      gradesByStudent: {
        kls_5a_stu_1: { nh: [40, null, null, null, null, null, null, null], asts: 45, asas: 50 },
      },
      katrolFinal: {
        enabled: false,
        method: 'to_kktp',
        alpha: 0.5,
        kktpTarget: 75,
        tierLowBoost: 10,
        tierMidBoost: 5,
        tierHighBoost: 2,
        propMinTarget: 75,
        propMaxTarget: 95,
        manualBoost: 0,
      },
      katrolQuick: {
        enabled: false,
        targetColumn: 'ASAS',
        method: 'raise_to_kktp',
        flatPoints: 0,
        kktpTarget: 75,
      },
    },
  };

  // Older backup has the good scores (even though its updatedAt is older than currentTarget!)
  const backupTarget = makeClass('kls_5a', 'Kelas 5A', ['Ani', 'Budi'], '2026-01-15T10:00:00.000Z');
  backupTarget.scores = {
    mat: {
      subjectId: 'mat',
      gradesByStudent: {
        kls_5a_stu_1: { nh: [92, null, null, null, null, null, null, null], asts: 90, asas: 94 },
      },
      katrolFinal: {
        enabled: false,
        method: 'to_kktp',
        alpha: 0.5,
        kktpTarget: 75,
        tierLowBoost: 10,
        tierMidBoost: 5,
        tierHighBoost: 2,
        propMinTarget: 75,
        propMaxTarget: 95,
        manualBoost: 0,
      },
      katrolQuick: {
        enabled: false,
        targetColumn: 'ASAS',
        method: 'raise_to_kktp',
        flatPoints: 0,
        kktpTarget: 75,
      },
    },
  };

  const { classes: nextClasses, restoredClassId } = restoreClassBundleIntoWorkspace({
    existingClasses: [sibling1, currentTarget],
    incomingBundle: backupTarget,
    targetClassId: 'kls_5a',
    mode: 'replace',
    nowIso: '2026-12-14T12:00:00.000Z',
  });

  assert.equal(restoredClassId, 'kls_5a');
  assert.equal(nextClasses.length, 2);
  // Sibling reference untouched
  assert.equal(nextClasses[0], sibling1);
  assert.deepEqual(
    nextClasses[1].students.map((s) => s.name),
    ['Ani', 'Budi']
  );
  assert.equal(nextClasses[1].scores.mat.gradesByStudent.kls_5a_stu_1.asts, 90);
  assert.equal(nextClasses[1].meta.updatedAt, '2026-12-14T12:00:00.000Z');
});

test('findMatchingClassInBackup matches exact ID, single-class files, and exact class names cleanly', () => {
  const cls5a = makeClass('kls_5a', 'Kelas 5A', ['Ani'], '2026-01-01T00:00:00.000Z');
  const cls6b = makeClass('kls_6b', 'Kelas 6B', ['Doni'], '2026-01-01T00:00:00.000Z');

  const singleFromOtherId = buildSingleClassBackupPayload(
    makeClass('old_id', 'Kelas 5A', ['Ani'], '2026-01-01T00:00:00.000Z')
  );
  assert.equal(
    findMatchingClassInBackup(singleFromOtherId, cls5a).matchType,
    'single_class_file'
  );

  const multiPayload = {
    version: 2,
    exportedAt: '2026-01-01T00:00:00.000Z',
    activeClassId: 'kls_5a',
    classes: [cls5a, cls6b],
  };
  assert.equal(
    findMatchingClassInBackup(multiPayload, cls6b).matched?.meta.id,
    'kls_6b'
  );
});

test('classifyDriveBackupFile distinguishes single-class vs multi-class Sheets and JSON files', () => {
  const cls5a = makeClass('kls_5a', 'Kelas 5A', ['Ani'], '2026-01-01T00:00:00.000Z');
  const cls6b = makeClass('kls_6b', 'Kelas 6B', ['Doni'], '2026-01-01T00:00:00.000Z');

  const singleSheet = classifyDriveBackupFile(
    {
      id: 's1',
      name: 'NILAIBAIK - Kelas 5A (14 Des)',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      appProperties: { app: 'nilaibaik', kind: 'database_crud', classId: 'kls_5a' },
    },
    [cls5a, cls6b]
  );
  assert.equal(singleSheet.kind, 'single_class_sheet');
  assert.equal(singleSheet.matchedClassId, 'kls_5a');

  const allSheet = classifyDriveBackupFile(
    {
      id: 's2',
      name: 'NILAIBAIK Database Lengkap (Semua Kelas)',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      appProperties: { app: 'nilaibaik', kind: 'all_classes_database', classCount: '2' },
    },
    [cls5a, cls6b]
  );
  assert.equal(allSheet.kind, 'all_classes_sheet');
  assert.equal(allSheet.matchedClassId, null);
});
