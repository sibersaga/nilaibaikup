import { createDefaultSchoolIdentity, stripSampleClasses } from '../data/seedData';
import type {
  AcademicReminder,
  CentralWorkspaceSnapshot,
  ClassBundle,
  MainDriveDatabaseRef,
  RaporTemplateConfig,
  RaporTemplateStore,
  SchoolIdentity,
  Student,
  Subject,
  SubjectScoreSheet,
  TeacherAccount,
  UserRole,
} from '../types/nilai';
import { PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI } from './raporTemplates';

export const ADMIN_EMAIL = 'websdn3purwosari@gmail.com';
export const DEFAULT_ADMIN_USERNAME = 'admin';
export const SYNTHETIC_AUTH_DOMAIN = 'akun.nilaibaik.local';

export function normalizeEmail(email: string | null | undefined): string {
  return String(email ?? '').trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const cleaned = normalizeEmail(email);
  return /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(cleaned) && cleaned.length <= 254;
}

export function normalizeUsername(username: string | null | undefined): string {
  return String(username ?? '').trim().toLowerCase();
}

export function isValidUsername(username: string | null | undefined): boolean {
  const cleaned = normalizeUsername(username);
  return (
    cleaned.length >= 3 &&
    cleaned.length <= 32 &&
    /^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(cleaned)
  );
}

export function isReservedAdminUsername(username: string | null | undefined): boolean {
  const cleaned = normalizeUsername(username);
  return cleaned === 'admin' || cleaned === 'administrator' || cleaned === 'superadmin';
}

export function usernameToAuthEmail(username: string): string {
  const cleaned = normalizeUsername(username);
  return `${cleaned}@${SYNTHETIC_AUTH_DOMAIN}`;
}

export function isSyntheticAuthEmail(email: string | null | undefined): boolean {
  const cleaned = normalizeEmail(email);
  return cleaned.endsWith(`@${SYNTHETIC_AUTH_DOMAIN}`);
}

export function extractUsernameFromAuthEmail(email: string | null | undefined): string {
  const cleaned = normalizeEmail(email);
  const suffix = `@${SYNTHETIC_AUTH_DOMAIN}`;
  if (!cleaned.endsWith(suffix)) return '';
  const candidate = cleaned.slice(0, -suffix.length);
  return isValidUsername(candidate) ? candidate : '';
}

export function deriveUsernameFromTeacherAccount(
  acc: Pick<TeacherAccount, 'id' | 'username' | 'email'>
): string {
  const direct = normalizeUsername(acc.username);
  if (isValidUsername(direct)) return direct;

  const fromSynthetic = extractUsernameFromAuthEmail(acc.email);
  if (fromSynthetic) return fromSynthetic;

  const emailLocal = normalizeEmail(acc.email).split('@')[0] ?? '';
  const sanitized = emailLocal
    .replace(/[^a-z0-9._-]+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .replace(/[._-]{2,}/g, '.')
    .slice(0, 32);
  if (isValidUsername(sanitized)) return sanitized;

  const idFallback = normalizeUsername(acc.id).replace(/[^a-z0-9_-]/g, '_').slice(0, 32);
  if (isValidUsername(idFallback)) return idFallback;

  return `guru_${Date.now().toString(36)}`.slice(0, 32);
}

export function resolveAdminLoginCandidateEmails(identifier: string): string[] {
  const raw = normalizeEmail(identifier);
  if (!raw) return [];

  if (raw.includes('@')) {
    if (raw === ADMIN_EMAIL) {
      return [ADMIN_EMAIL, usernameToAuthEmail(DEFAULT_ADMIN_USERNAME)];
    }
    if (isSyntheticAuthEmail(raw)) {
      return [raw];
    }
    return [];
  }

  if (!isValidUsername(raw)) return [];
  const synthetic = usernameToAuthEmail(raw);
  if (raw === DEFAULT_ADMIN_USERNAME) {
    return [synthetic, ADMIN_EMAIL];
  }
  return [synthetic];
}

export function isAllowedAdminEmail(
  email: string | null | undefined,
  emailVerified = true
): boolean {
  if (!emailVerified || !email) return false;
  return normalizeEmail(email) === ADMIN_EMAIL;
}

export function resolveUserRoleFromAccount(
  email: string | null | undefined,
  emailVerified: boolean,
  teacherAccount: TeacherAccount | null | undefined,
  options?: { isClaimedAdmin?: boolean }
): {
  status: 'admin' | 'teacher' | 'inactive' | 'unauthorized';
  role: UserRole | null;
} {
  if (options?.isClaimedAdmin) {
    return { status: 'admin', role: 'admin' };
  }

  const lower = normalizeEmail(email);
  if (!lower) {
    return { status: 'unauthorized', role: null };
  }

  if (isAllowedAdminEmail(lower, emailVerified)) {
    return { status: 'admin', role: 'admin' };
  }

  const syntheticUsername = extractUsernameFromAuthEmail(lower);
  if (teacherAccount) {
    const teacherUsername = deriveUsernameFromTeacherAccount(teacherAccount);
    const matchesUsername =
      Boolean(syntheticUsername) && teacherUsername === syntheticUsername;
    const matchesVerifiedEmail =
      emailVerified &&
      Boolean(teacherAccount.email) &&
      normalizeEmail(teacherAccount.email) === lower;

    if (matchesUsername || matchesVerifiedEmail) {
      if (!teacherAccount.active) {
        return { status: 'inactive', role: null };
      }
      return { status: 'teacher', role: 'teacher' };
    }
  }

  return { status: 'unauthorized', role: null };
}

export function computeAssignedTeacherUsernamesForClass(
  classId: string,
  teacherAccounts: TeacherAccount[]
): string[] {
  const usernames = new Set<string>();
  for (const acc of teacherAccounts) {
    if (!acc.active) continue;
    if (!acc.assignedClassIds.includes(classId)) continue;
    const uname = deriveUsernameFromTeacherAccount(acc);
    if (isValidUsername(uname)) {
      usernames.add(uname);
    }
  }
  return Array.from(usernames).sort();
}

export function computeAssignedTeacherEmailsForClass(
  classId: string,
  teacherAccounts: TeacherAccount[]
): string[] {
  const emails = new Set<string>();
  for (const acc of teacherAccounts) {
    if (!acc.active) continue;
    if (!acc.assignedClassIds.includes(classId)) continue;
    const normalized = normalizeEmail(acc.email);
    if (isValidEmailAddress(normalized)) {
      emails.add(normalized);
    } else {
      const uname = deriveUsernameFromTeacherAccount(acc);
      if (isValidUsername(uname)) {
        emails.add(usernameToAuthEmail(uname));
      }
    }
  }
  return Array.from(emails).sort();
}

export function syncAssignedTeachersAcrossClasses(
  classes: ClassBundle[],
  teacherAccounts: TeacherAccount[]
): ClassBundle[] {
  return classes.map((cls) => {
    const nextEmails = computeAssignedTeacherEmailsForClass(
      cls.meta.id,
      teacherAccounts
    );
    const nextUsernames = computeAssignedTeacherUsernamesForClass(
      cls.meta.id,
      teacherAccounts
    );

    const hasEmailsArray = Array.isArray(cls.meta.assignedTeacherEmails);
    const prevEmails = (cls.meta.assignedTeacherEmails ?? [])
      .map(normalizeEmail)
      .sort();
    const emailsSame =
      hasEmailsArray &&
      nextEmails.length === prevEmails.length &&
      nextEmails.every((e, i) => e === prevEmails[i]);

    const hasUsernamesArray = Array.isArray(cls.meta.assignedTeacherUsernames);
    const prevUsernames = (cls.meta.assignedTeacherUsernames ?? [])
      .map(normalizeUsername)
      .sort();
    const usernamesSame =
      hasUsernamesArray &&
      nextUsernames.length === prevUsernames.length &&
      nextUsernames.every((u, i) => u === prevUsernames[i]);

    if (emailsSame && usernamesSame) {
      return cls;
    }

    return {
      ...cls,
      meta: {
        ...cls.meta,
        assignedTeacherUsernames: nextUsernames,
        assignedTeacherEmails: nextEmails,
      },
    };
  });
}

export const syncAssignedEmailsAcrossClasses = syncAssignedTeachersAcrossClasses;

export function getAccessibleClassesForRole(
  classes: ClassBundle[],
  role: UserRole | null,
  userEmailOrUsername: string | null | undefined,
  teacherAccount?: TeacherAccount | null
): ClassBundle[] {
  if (role === 'admin') return classes;
  if (role !== 'teacher') return [];

  const lower = normalizeEmail(userEmailOrUsername);
  const usernameFromEmail = extractUsernameFromAuthEmail(lower);
  const directUsername =
    usernameFromEmail ||
    normalizeUsername(teacherAccount?.username) ||
    (!lower.includes('@') ? normalizeUsername(lower) : '');

  const assignedIds = new Set(teacherAccount?.assignedClassIds ?? []);
  return classes.filter(
    (cls) =>
      assignedIds.has(cls.meta.id) ||
      (directUsername.length > 0 &&
        (cls.meta.assignedTeacherUsernames ?? [])
          .map(normalizeUsername)
          .includes(directUsername)) ||
      (lower.length > 0 &&
        (cls.meta.assignedTeacherEmails ?? [])
          .map(normalizeEmail)
          .includes(lower))
  );
}

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now()}`;
}

export interface MergedWorkspaceResult {
  classes: ClassBundle[];
  activeClassId: string;
  raporTemplates: RaporTemplateStore;
  hasLocalAdditionsForCloud: boolean;
}

function parseIsoTime(val: string | undefined): number {
  if (!val) return 0;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? ms : 0;
}

export function mergeCloudAndLocalWorkspaces(params: {
  cloudClasses: ClassBundle[];
  cloudActiveClassId: string;
  cloudTemplates: RaporTemplateStore | null;
  localClasses: ClassBundle[];
  localActiveClassId: string;
  localTemplates: RaporTemplateStore;
}): MergedWorkspaceResult {
  const { cleaned: cleanCloudClasses } = stripSampleClasses(params.cloudClasses);
  const { cleaned: cleanLocalClasses } = stripSampleClasses(params.localClasses);

  const mergedMap = new Map<string, ClassBundle>();
  let hasLocalAdditionsForCloud = false;

  for (const cls of cleanCloudClasses) {
    mergedMap.set(cls.meta.id, cls);
  }

  for (const localCls of cleanLocalClasses) {
    const cloudMatch = mergedMap.get(localCls.meta.id);
    if (!cloudMatch) {
      mergedMap.set(localCls.meta.id, localCls);
      hasLocalAdditionsForCloud = true;
    } else {
      const localTime = parseIsoTime(localCls.meta.updatedAt);
      const cloudTime = parseIsoTime(cloudMatch.meta.updatedAt);
      if (localTime > cloudTime) {
        mergedMap.set(localCls.meta.id, localCls);
        hasLocalAdditionsForCloud = true;
      }
    }
  }

  const classes = Array.from(mergedMap.values());
  const validClassIds = new Set(classes.map((c) => c.meta.id));
  const activeClassId = validClassIds.has(params.cloudActiveClassId)
    ? params.cloudActiveClassId
    : validClassIds.has(params.localActiveClassId)
    ? params.localActiveClassId
    : classes[0]?.meta.id ?? '';

  // Merge custom rapor templates
  const templateMap = new Map<string, RaporTemplateConfig>();
  for (const tpl of params.cloudTemplates?.customTemplates ?? []) {
    templateMap.set(tpl.id, tpl);
  }
  for (const localTpl of params.localTemplates.customTemplates ?? []) {
    const existing = templateMap.get(localTpl.id);
    if (!existing) {
      templateMap.set(localTpl.id, localTpl);
      hasLocalAdditionsForCloud = true;
    } else if (parseIsoTime(localTpl.updatedAt) > parseIsoTime(existing.updatedAt)) {
      templateMap.set(localTpl.id, localTpl);
      hasLocalAdditionsForCloud = true;
    }
  }

  const activeTemplateId =
    params.cloudTemplates?.activeTemplateId ||
    params.localTemplates.activeTemplateId;

  return {
    classes,
    activeClassId,
    raporTemplates: {
      activeTemplateId,
      customTemplates: Array.from(templateMap.values()),
    },
    hasLocalAdditionsForCloud,
  };
}

export function createEmptyCentralWorkspaceSnapshot(): CentralWorkspaceSnapshot {
  return {
    revision: 0,
    updatedAt: new Date(0).toISOString(),
    activeClassId: '',
    classes: [],
    raporTemplates: {
      activeTemplateId: PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI.id,
      customTemplates: [],
    },
    teacherAccounts: [],
    globalSchoolIdentity: createDefaultSchoolIdentity(),
    mainDriveSource: null,
  };
}

function mergeRemindersNonDestructive(
  older: AcademicReminder[] = [],
  newer: AcademicReminder[] = []
): AcademicReminder[] {
  const map = new Map<string, AcademicReminder>();
  for (const r of older) {
    if (r?.id) map.set(r.id, r);
  }
  for (const r of newer) {
    if (r?.id) map.set(r.id, r);
  }
  return Array.from(map.values());
}

function mergeStudentsNonDestructive(
  older: Student[],
  newer: Student[]
): Student[] {
  const map = new Map<string, Student>();
  for (const s of older) {
    if (s?.id) map.set(s.id, s);
  }
  for (const s of newer) {
    if (!s?.id) continue;
    const prev = map.get(s.id);
    if (!prev) {
      map.set(s.id, s);
    } else {
      map.set(s.id, {
        ...prev,
        ...s,
        attendanceByMonth: {
          ...(prev.attendanceByMonth ?? {}),
          ...(s.attendanceByMonth ?? {}),
        },
        p5Dimensions:
          Array.isArray(s.p5Dimensions) && s.p5Dimensions.length > 0
            ? s.p5Dimensions
            : prev.p5Dimensions ?? [],
        positiveTags:
          Array.isArray(s.positiveTags) && s.positiveTags.length > 0
            ? s.positiveTags
            : prev.positiveTags ?? [],
        improvementTags:
          Array.isArray(s.improvementTags) && s.improvementTags.length > 0
            ? s.improvementTags
            : prev.improvementTags ?? [],
        homeroomNote: s.homeroomNote?.trim()
          ? s.homeroomNote
          : prev.homeroomNote ?? '',
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.orderIndex - b.orderIndex);
}

function mergeSubjectsNonDestructive(
  older: Subject[],
  newer: Subject[]
): Subject[] {
  const map = new Map<string, Subject>();
  for (const sub of older) {
    if (sub?.id) map.set(sub.id, sub);
  }
  for (const sub of newer) {
    if (!sub?.id) continue;
    map.set(sub.id, sub);
  }
  return Array.from(map.values()).sort((a, b) => a.orderIndex - b.orderIndex);
}

function mergeScoreSheetsNonDestructive(
  olderScores: Record<string, SubjectScoreSheet>,
  newerScores: Record<string, SubjectScoreSheet>
): Record<string, SubjectScoreSheet> {
  const merged: Record<string, SubjectScoreSheet> = {};
  const allSubjectIds = new Set([
    ...Object.keys(olderScores ?? {}),
    ...Object.keys(newerScores ?? {}),
  ]);

  for (const subjectId of allSubjectIds) {
    const oldSheet = olderScores?.[subjectId];
    const newSheet = newerScores?.[subjectId];
    if (!oldSheet && newSheet) {
      merged[subjectId] = newSheet;
      continue;
    }
    if (oldSheet && !newSheet) {
      merged[subjectId] = oldSheet;
      continue;
    }
    if (!oldSheet || !newSheet) continue;

    const mergedGrades: SubjectScoreSheet['gradesByStudent'] = {
      ...(oldSheet.gradesByStudent ?? {}),
    };
    for (const [stuId, newEntry] of Object.entries(newSheet.gradesByStudent ?? {})) {
      const oldEntry = mergedGrades[stuId];
      if (!oldEntry) {
        mergedGrades[stuId] = newEntry;
      } else {
        const mergedNh = Array.from({ length: 8 }, (_, idx) => {
          const newVal = Array.isArray(newEntry.nh) ? newEntry.nh[idx] ?? null : null;
          const oldVal = Array.isArray(oldEntry.nh) ? oldEntry.nh[idx] ?? null : null;
          return newVal !== null ? newVal : oldVal;
        });
        mergedGrades[stuId] = {
          ...oldEntry,
          ...newEntry,
          nh: mergedNh,
          asts: newEntry.asts !== null ? newEntry.asts : oldEntry.asts,
          asas: newEntry.asas !== null ? newEntry.asas : oldEntry.asas,
        };
      }
    }

    const mergedDescriptions: Record<string, string> = {
      ...(oldSheet.eraporDescriptions ?? {}),
    };
    for (const [stuId, desc] of Object.entries(newSheet.eraporDescriptions ?? {})) {
      if (typeof desc === 'string' && desc.trim()) {
        mergedDescriptions[stuId] = desc;
      }
    }

    merged[subjectId] = {
      ...oldSheet,
      ...newSheet,
      subjectId,
      gradesByStudent: mergedGrades,
      ...(Object.keys(mergedDescriptions).length > 0
        ? { eraporDescriptions: mergedDescriptions }
        : {}),
    };
  }

  return merged;
}

export function mergeClassBundlesSmart(
  baseClass: ClassBundle,
  incomingClass: ClassBundle
): ClassBundle {
  const baseMs = parseIsoTime(baseClass.meta.updatedAt);
  const incomingMs = parseIsoTime(incomingClass.meta.updatedAt);
  const incomingIsNewer = incomingMs >= baseMs;
  const older = incomingIsNewer ? baseClass : incomingClass;
  const newer = incomingIsNewer ? incomingClass : baseClass;

  const resolvedUpdatedAt = new Date(
    Math.max(baseMs, incomingMs, Date.now())
  ).toISOString();

  return {
    meta: {
      ...older.meta,
      ...newer.meta,
      id: baseClass.meta.id,
      schoolIdentity: {
        ...older.meta.schoolIdentity,
        ...newer.meta.schoolIdentity,
      },
      classIdentity: {
        ...older.meta.classIdentity,
        ...newer.meta.classIdentity,
      },
      gradingConfig: {
        ...older.meta.gradingConfig,
        ...newer.meta.gradingConfig,
      },
      reminders: mergeRemindersNonDestructive(
        older.meta.reminders,
        newer.meta.reminders
      ),
      updatedAt: resolvedUpdatedAt,
    },
    students: mergeStudentsNonDestructive(older.students, newer.students),
    subjects: mergeSubjectsNonDestructive(older.subjects, newer.subjects),
    scores: mergeScoreSheetsNonDestructive(older.scores, newer.scores),
  };
}

export interface CentralMergePayload {
  classes: ClassBundle[];
  activeClassId?: string;
  raporTemplates?: RaporTemplateStore;
  teacherAccounts?: TeacherAccount[];
  globalSchoolIdentity?: SchoolIdentity;
  deletedClassIds?: string[];
  scopeRole?: UserRole;
  baseRevision?: number;
  mergeMode?: 'smart_merge' | 'authoritative_per_class' | 'non_destructive';
  mainDriveSource?: MainDriveDatabaseRef | null;
}

export function mergeCentralWorkspaceState(
  current: CentralWorkspaceSnapshot,
  incoming: CentralMergePayload
): CentralWorkspaceSnapshot {
  const nowIso = new Date().toISOString();
  const { cleaned: cleanCurrent } = stripSampleClasses(current.classes ?? []);
  const { cleaned: cleanIncoming } = stripSampleClasses(incoming.classes ?? []);

  const isSequentialEdit =
    incoming.mergeMode !== 'non_destructive' &&
    ((typeof incoming.baseRevision === 'number' &&
      incoming.baseRevision === current.revision) ||
      incoming.mergeMode === 'authoritative_per_class');

  const classMap = new Map<string, ClassBundle>();
  for (const cls of cleanCurrent) {
    if (cls?.meta?.id) {
      classMap.set(cls.meta.id, cls);
    }
  }

  // Only Admin can explicitly delete classes by ID
  if (
    incoming.scopeRole === 'admin' &&
    Array.isArray(incoming.deletedClassIds)
  ) {
    for (const delId of incoming.deletedClassIds) {
      if (typeof delId === 'string' && delId.trim()) {
        classMap.delete(delId);
      }
    }
  }

  // Merge incoming classes per classId without overwriting sibling classes
  for (const incCls of cleanIncoming) {
    if (!incCls?.meta?.id) continue;
    const existing = classMap.get(incCls.meta.id);
    if (!existing) {
      classMap.set(incCls.meta.id, incCls);
    } else if (isSequentialEdit) {
      classMap.set(incCls.meta.id, incCls);
    } else {
      classMap.set(incCls.meta.id, mergeClassBundlesSmart(existing, incCls));
    }
  }

  let nextTeachers = current.teacherAccounts ?? [];
  if (Array.isArray(incoming.teacherAccounts)) {
    if (incoming.scopeRole === 'admin' && isSequentialEdit) {
      nextTeachers = incoming.teacherAccounts;
    } else {
      const teacherMap = new Map<string, TeacherAccount>();
      for (const acc of nextTeachers) {
        if (acc?.id) teacherMap.set(acc.id, acc);
      }
      for (const acc of incoming.teacherAccounts) {
        if (!acc?.id) continue;
        const prev = teacherMap.get(acc.id);
        if (!prev || parseIsoTime(acc.updatedAt) >= parseIsoTime(prev.updatedAt)) {
          teacherMap.set(acc.id, acc);
        }
      }
      nextTeachers = Array.from(teacherMap.values());
    }
  }

  const nextClasses = syncAssignedTeachersAcrossClasses(
    Array.from(classMap.values()),
    nextTeachers
  );

  // Merge custom rapor templates non-destructively
  const tplMap = new Map<string, RaporTemplateConfig>();
  for (const tpl of current.raporTemplates?.customTemplates ?? []) {
    if (tpl?.id) tplMap.set(tpl.id, tpl);
  }
  for (const tpl of incoming.raporTemplates?.customTemplates ?? []) {
    if (!tpl?.id) continue;
    const prev = tplMap.get(tpl.id);
    if (!prev || parseIsoTime(tpl.updatedAt) >= parseIsoTime(prev.updatedAt)) {
      tplMap.set(tpl.id, tpl);
    }
  }

  const nextActiveTemplateId =
    incoming.raporTemplates?.activeTemplateId &&
    (incoming.scopeRole === 'admin' || isSequentialEdit || !current.raporTemplates?.activeTemplateId)
      ? incoming.raporTemplates.activeTemplateId
      : current.raporTemplates?.activeTemplateId ||
        PRESET_TEMPLATE_KURIKULUM_MERDEKA_RESMI.id;

  let nextGlobalIdentity = current.globalSchoolIdentity ?? createDefaultSchoolIdentity();
  if (incoming.globalSchoolIdentity) {
    if (incoming.scopeRole === 'admin' && isSequentialEdit) {
      nextGlobalIdentity = incoming.globalSchoolIdentity;
    } else if (
      incoming.globalSchoolIdentity.schoolName?.trim() &&
      (!nextGlobalIdentity.schoolName?.trim() || incoming.scopeRole === 'admin')
    ) {
      nextGlobalIdentity = {
        ...nextGlobalIdentity,
        ...incoming.globalSchoolIdentity,
      };
    }
  }

  const validIds = new Set(nextClasses.map((c) => c.meta.id));
  const resolvedActiveClassId =
    incoming.activeClassId && validIds.has(incoming.activeClassId)
      ? incoming.activeClassId
      : current.activeClassId && validIds.has(current.activeClassId)
      ? current.activeClassId
      : nextClasses[0]?.meta.id ?? '';

  const resolvedMainDriveSource =
    incoming.mainDriveSource !== undefined
      ? incoming.mainDriveSource
      : current.mainDriveSource ?? null;

  return {
    revision: (current.revision ?? 0) + 1,
    updatedAt: nowIso,
    activeClassId: resolvedActiveClassId,
    classes: nextClasses,
    raporTemplates: {
      activeTemplateId: nextActiveTemplateId,
      customTemplates: Array.from(tplMap.values()),
    },
    teacherAccounts: nextTeachers,
    globalSchoolIdentity: nextGlobalIdentity,
    mainDriveSource: resolvedMainDriveSource,
  };
}

