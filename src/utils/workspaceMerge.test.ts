import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyClassBundle, stripSampleClasses } from '../data/seedData';
import type { TeacherAccount } from '../types/nilai';
import {
  ADMIN_EMAIL,
  computeAssignedTeacherEmailsForClass,
  computeAssignedTeacherUsernamesForClass,
  createEmptyCentralWorkspaceSnapshot,
  deriveUsernameFromTeacherAccount,
  extractUsernameFromAuthEmail,
  getAccessibleClassesForRole,
  isAllowedAdminEmail,
  isValidUsername,
  mergeCentralWorkspaceState,
  mergeClassBundlesSmart,
  mergeCloudAndLocalWorkspaces,
  resolveAdminLoginCandidateEmails,
  resolveUserRoleFromAccount,
  sanitizeDocId,
  syncAssignedTeachersAcrossClasses,
  usernameToAuthEmail,
} from './workspaceMerge';
import { DEFAULT_KATROL_FINAL, DEFAULT_KATROL_QUICK } from './calculations';
import { PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI } from './raporTemplates';

test('username normalization and synthetic auth email mapping', () => {
  assert.equal(isValidUsername('sari.1'), true);
  assert.equal(isValidUsername('budi_guru'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('.sari'), false);
  assert.equal(isValidUsername('sari..1'), false);
  assert.equal(isValidUsername('sari@gmail.com'), false);

  assert.equal(usernameToAuthEmail(' Budi.1 '), 'budi.1@akun.nilaibaik.local');
  assert.equal(extractUsernameFromAuthEmail('budi.1@akun.nilaibaik.local'), 'budi.1');
  assert.equal(extractUsernameFromAuthEmail('budi@gmail.com'), '');

  assert.deepEqual(resolveAdminLoginCandidateEmails('admin'), [
    'admin@akun.nilaibaik.local',
    ADMIN_EMAIL,
  ]);
  assert.deepEqual(resolveAdminLoginCandidateEmails('WebSDN3Purwosari@GMAIL.COM'), [
    ADMIN_EMAIL,
    'admin@akun.nilaibaik.local',
  ]);
  assert.deepEqual(resolveAdminLoginCandidateEmails('other@gmail.com'), []);
});

test('isAllowedAdminEmail restricts verified Gmail login strictly to admin email', () => {
  assert.equal(isAllowedAdminEmail(ADMIN_EMAIL, true), true);
  assert.equal(isAllowedAdminEmail('WebSDN3Purwosari@GMAIL.COM ', true), true);
  assert.equal(isAllowedAdminEmail(ADMIN_EMAIL, false), false);
  assert.equal(isAllowedAdminEmail('guru@sdn3.sch.id', true), false);
  assert.equal(isAllowedAdminEmail(null, true), false);
});

test('resolveUserRoleFromAccount handles claimed admin, username teacher, inactive teacher, and unauthorized', () => {
  const activeTeacher: TeacherAccount = {
    id: 'guru_1',
    name: 'Ibu Sari',
    username: 'sari.kelas1',
    email: 'sari.kelas1@akun.nilaibaik.local',
    nip: '19880101',
    active: true,
    assignedClassIds: ['kelas_1a'],
    updatedAt: '2026-12-10T00:00:00Z',
  };
  const inactiveTeacher: TeacherAccount = { ...activeTeacher, active: false };

  // Claimed Admin works even when emailVerified is false (email/password auth)
  assert.deepEqual(
    resolveUserRoleFromAccount('admin@akun.nilaibaik.local', false, null, {
      isClaimedAdmin: true,
    }),
    { status: 'admin', role: 'admin' }
  );

  assert.deepEqual(resolveUserRoleFromAccount(ADMIN_EMAIL, true, null), {
    status: 'admin',
    role: 'admin',
  });

  // Username teacher works with emailVerified=false via synthetic domain
  assert.deepEqual(
    resolveUserRoleFromAccount('sari.kelas1@akun.nilaibaik.local', false, activeTeacher),
    { status: 'teacher', role: 'teacher' }
  );
  assert.deepEqual(
    resolveUserRoleFromAccount('sari.kelas1@akun.nilaibaik.local', false, inactiveTeacher),
    { status: 'inactive', role: null }
  );
  assert.deepEqual(
    resolveUserRoleFromAccount('stranger@akun.nilaibaik.local', false, activeTeacher),
    { status: 'unauthorized', role: null }
  );
  // Legacy unverified normal Gmail without claimed admin or synthetic domain is rejected
  assert.deepEqual(
    resolveUserRoleFromAccount('sari@sdn3.sch.id', false, activeTeacher),
    { status: 'unauthorized', role: null }
  );
});

test('syncAssignedTeachersAcrossClasses and getAccessibleClassesForRole scope teachers by username and legacy email', () => {
  const c1 = createEmptyClassBundle({ id: 'kelas_1a', name: 'Kelas 1A' });
  const c2 = createEmptyClassBundle({ id: 'kelas_2b', name: 'Kelas 2B' });

  const accounts: TeacherAccount[] = [
    {
      id: 'guru_1',
      name: 'Pak Budi',
      username: 'budi.guru',
      email: 'budi.guru@akun.nilaibaik.local',
      nip: '',
      active: true,
      assignedClassIds: ['kelas_1a'],
      updatedAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'guru_2',
      name: 'Ibu Nonaktif',
      username: 'nonaktif',
      email: 'nonaktif@akun.nilaibaik.local',
      nip: '',
      active: false,
      assignedClassIds: ['kelas_1a', 'kelas_2b'],
      updatedAt: '2026-12-10T00:00:00Z',
    },
  ];

  assert.equal(deriveUsernameFromTeacherAccount(accounts[0]), 'budi.guru');
  assert.deepEqual(computeAssignedTeacherUsernamesForClass('kelas_1a', accounts), [
    'budi.guru',
  ]);
  assert.deepEqual(computeAssignedTeacherEmailsForClass('kelas_1a', accounts), [
    'budi.guru@akun.nilaibaik.local',
  ]);

  const synced = syncAssignedTeachersAcrossClasses([c1, c2], accounts);
  assert.deepEqual(synced[0].meta.assignedTeacherUsernames, ['budi.guru']);
  assert.deepEqual(synced[0].meta.assignedTeacherEmails, [
    'budi.guru@akun.nilaibaik.local',
  ]);
  assert.deepEqual(synced[1].meta.assignedTeacherUsernames, []);
  assert.deepEqual(synced[1].meta.assignedTeacherEmails, []);

  assert.equal(
    getAccessibleClassesForRole(synced, 'admin', ADMIN_EMAIL).length,
    2
  );
  const budiClasses = getAccessibleClassesForRole(
    synced,
    'teacher',
    'budi.guru@akun.nilaibaik.local',
    accounts[0]
  );
  assert.equal(budiClasses.length, 1);
  assert.equal(budiClasses[0].meta.id, 'kelas_1a');
});

test('stripSampleClasses removes kelas_5a_contoh sample class while keeping real classes', () => {
  const sample = createEmptyClassBundle({ id: 'kelas_5a_contoh', name: 'Kelas V-A' });
  const realClass = createEmptyClassBundle({ id: 'kelas_4b_real', name: 'Kelas IV-B' });

  const { cleaned, removedSample } = stripSampleClasses([sample, realClass]);
  assert.equal(removedSample, true);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].meta.id, 'kelas_4b_real');
});

test('mergeCloudAndLocalWorkspaces preserves all classes from cloud and unsynced local classes', () => {
  const cloudClass = createEmptyClassBundle({ id: 'kelas_cloud_1', name: 'Kelas 1A' });
  cloudClass.meta.updatedAt = '2026-12-10T08:00:00.000Z';

  const localNewClass = createEmptyClassBundle({ id: 'kelas_local_2', name: 'Kelas 2A' });
  localNewClass.meta.updatedAt = '2026-12-12T08:00:00.000Z';

  const result = mergeCloudAndLocalWorkspaces({
    cloudClasses: [cloudClass],
    cloudActiveClassId: 'kelas_cloud_1',
    cloudTemplates: {
      activeTemplateId: PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI.id,
      customTemplates: [],
    },
    localClasses: [localNewClass],
    localActiveClassId: 'kelas_local_2',
    localTemplates: {
      activeTemplateId: PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI.id,
      customTemplates: [],
    },
  });

  assert.equal(result.classes.length, 2);
  assert.equal(result.hasLocalAdditionsForCloud, true);
  assert.equal(result.activeClassId, 'kelas_cloud_1');
  assert.ok(result.classes.some((c) => c.meta.id === 'kelas_cloud_1'));
  assert.ok(result.classes.some((c) => c.meta.id === 'kelas_local_2'));
});

test('sanitizeDocId converts invalid characters into Firestore-safe document IDs', () => {
  assert.equal(sanitizeDocId('kelas 5A/2026'), 'kelas_5A_2026');
  assert.match(sanitizeDocId('valid_id-1'), /^[a-zA-Z0-9_-]+$/);
});

test('mergeCentralWorkspaceState isolates edits per class across concurrent users and restricts deletion to Admin', () => {
  const baseEmpty = createEmptyCentralWorkspaceSnapshot();
  const class1 = createEmptyClassBundle({ id: 'kelas_1a', name: 'Kelas 1A' });
  const class2 = createEmptyClassBundle({ id: 'kelas_2b', name: 'Kelas 2B' });

  // Teacher 1 saves Class 1A
  const rev1 = mergeCentralWorkspaceState(baseEmpty, {
    classes: [class1],
    activeClassId: 'kelas_1a',
    scopeRole: 'teacher',
    baseRevision: 0,
  });
  assert.equal(rev1.revision, 1);
  assert.equal(rev1.classes.length, 1);

  // Teacher 2 concurrently saves Class 2B (starting from stale baseRevision 0)
  const rev2 = mergeCentralWorkspaceState(rev1, {
    classes: [class2],
    activeClassId: 'kelas_2b',
    scopeRole: 'teacher',
    baseRevision: 0,
  });
  assert.equal(rev2.revision, 2);
  assert.equal(rev2.classes.length, 2);
  assert.ok(rev2.classes.some((c) => c.meta.id === 'kelas_1a'));
  assert.ok(rev2.classes.some((c) => c.meta.id === 'kelas_2b'));

  // Teacher cannot delete sibling classes even if deletedClassIds is passed
  const blockedDelete = mergeCentralWorkspaceState(rev2, {
    classes: [],
    deletedClassIds: ['kelas_1a'],
    scopeRole: 'teacher',
    baseRevision: 2,
  });
  assert.equal(blockedDelete.classes.length, 2);

  // Admin explicitly deleting kelas_1a removes only kelas_1a while keeping kelas_2b
  const adminDelete = mergeCentralWorkspaceState(rev2, {
    classes: [],
    deletedClassIds: ['kelas_1a'],
    scopeRole: 'admin',
    baseRevision: 2,
  });
  assert.equal(adminDelete.classes.length, 1);
  assert.equal(adminDelete.classes[0].meta.id, 'kelas_2b');
});

test('mergeClassBundlesSmart combines students and scores non-destructively on stale-revision overlap', () => {
  const base = createEmptyClassBundle({ id: 'kelas_5a', name: 'Kelas 5A' });
  base.meta.updatedAt = '2026-12-10T10:00:00.000Z';
  base.students = [
    {
      id: 'stu_1',
      orderIndex: 0,
      nis: '101',
      nisn: '001',
      name: 'Ani',
      gender: 'P',
      attendanceByMonth: {},
      p5Dimensions: [],
      positiveTags: [],
      improvementTags: [],
      homeroomNote: '',
      ekskulRecords: [],
      achievements: [],
    },
  ];
  base.scores = {
    sub_mat: {
      subjectId: 'sub_mat',
      gradesByStudent: {
        stu_1: {
          nh: [85, null, null, null, null, null, null, null],
          asts: 80,
          asas: null,
        },
      },
      katrolFinal: DEFAULT_KATROL_FINAL(75),
      katrolQuick: DEFAULT_KATROL_QUICK(75),
    },
  };

  const incoming = createEmptyClassBundle({ id: 'kelas_5a', name: 'Kelas 5A' });
  incoming.meta.updatedAt = '2026-12-10T10:05:00.000Z';
  incoming.students = [
    {
      id: 'stu_2',
      orderIndex: 1,
      nis: '102',
      nisn: '002',
      name: 'Budi',
      gender: 'L',
      attendanceByMonth: {},
      p5Dimensions: [],
      positiveTags: [],
      improvementTags: [],
      homeroomNote: '',
      ekskulRecords: [],
      achievements: [],
    },
  ];
  incoming.scores = {
    sub_mat: {
      subjectId: 'sub_mat',
      gradesByStudent: {
        stu_1: {
          nh: [null, 90, null, null, null, null, null, null],
          asts: null,
          asas: 88,
        },
      },
      katrolFinal: DEFAULT_KATROL_FINAL(75),
      katrolQuick: DEFAULT_KATROL_QUICK(75),
    },
  };

  const merged = mergeClassBundlesSmart(base, incoming);
  assert.equal(merged.students.length, 2);
  assert.deepEqual(merged.scores.sub_mat.gradesByStudent.stu_1.nh.slice(0, 2), [85, 90]);
  assert.equal(merged.scores.sub_mat.gradesByStudent.stu_1.asts, 80);
  assert.equal(merged.scores.sub_mat.gradesByStudent.stu_1.asas, 88);
});
