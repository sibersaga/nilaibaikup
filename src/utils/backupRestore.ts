import type { DriveFileInfo } from '../services/googleWorkspace';
import type {
  ClassBundle,
  RaporTemplateStore,
  SchoolIdentity,
  TeacherAccount,
  WorkspaceBackupPayload,
} from '../types/nilai';
import {
  mergeClassBundlesSmart,
  syncAssignedTeachersAcrossClasses,
} from './workspaceMerge';

export interface RestoreBackupOptions {
  /** When provided, ONLY this class ID is updated; all sibling classes and global settings remain untouched. */
  targetClassId?: string;
  /** When restoring from a multi-class file into a single target class, selects which source class ID in the backup to restore. */
  sourceClassId?: string;
  /** 'replace' restores the backed-up class snapshot authoritatively; 'smart_merge' merges non-destructively. Defaults to 'replace'. */
  mode?: 'replace' | 'smart_merge';
}

export function buildClassBackupSlug(className: string): string {
  const slug = String(className || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'Kelas';
}

export function buildClassBackupFileName(
  cls: ClassBundle,
  dateIso = new Date().toISOString().slice(0, 10)
): string {
  return `NILAIBAIK_Kelas_${buildClassBackupSlug(cls.meta.name)}_${dateIso}.json`;
}

export function buildSingleClassBackupPayload(
  cls: ClassBundle,
  raporTemplates?: RaporTemplateStore
): WorkspaceBackupPayload {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    activeClassId: cls.meta.id,
    classes: [cls],
    ...(raporTemplates ? { raporTemplates } : {}),
  };
}

export function buildAllClassesBackupPayload(params: {
  classes: ClassBundle[];
  activeClassId: string;
  raporTemplates?: RaporTemplateStore;
  teacherAccounts?: TeacherAccount[];
  globalSchoolIdentity?: SchoolIdentity;
}): WorkspaceBackupPayload {
  return {
    version: 2,
    exportedAt: new Date().toISOString(),
    activeClassId: params.activeClassId || params.classes[0]?.meta.id || '',
    classes: params.classes,
    ...(params.raporTemplates ? { raporTemplates: params.raporTemplates } : {}),
    ...(params.teacherAccounts ? { teacherAccounts: params.teacherAccounts } : {}),
    ...(params.globalSchoolIdentity
      ? { globalSchoolIdentity: params.globalSchoolIdentity }
      : {}),
  };
}

export function findMatchingClassInBackup(
  payload: WorkspaceBackupPayload | null | undefined,
  targetClass: ClassBundle
): {
  matched: ClassBundle | null;
  matchType: 'exact_id' | 'single_class_file' | 'exact_name' | 'ambiguous' | 'none';
} {
  const list = Array.isArray(payload?.classes) ? payload.classes : [];
  if (list.length === 0) {
    return { matched: null, matchType: 'none' };
  }

  const byId = list.find((c) => c?.meta?.id === targetClass.meta.id);
  if (byId) {
    return { matched: byId, matchType: 'exact_id' };
  }

  if (list.length === 1) {
    return { matched: list[0], matchType: 'single_class_file' };
  }

  const targetName = targetClass.meta.name.trim().toLowerCase();
  if (targetName) {
    const byName = list.filter(
      (c) => (c?.meta?.name || '').trim().toLowerCase() === targetName
    );
    if (byName.length === 1) {
      return { matched: byName[0], matchType: 'exact_name' };
    }
  }

  return { matched: null, matchType: 'ambiguous' };
}

export function restoreClassBundleIntoWorkspace(params: {
  existingClasses: ClassBundle[];
  incomingBundle: ClassBundle;
  targetClassId?: string;
  teacherAccounts?: TeacherAccount[];
  mode?: 'replace' | 'smart_merge';
  nowIso?: string;
}): {
  classes: ClassBundle[];
  restoredClassId: string;
} {
  const nowIso = params.nowIso || new Date().toISOString();
  const resolvedTargetId = params.targetClassId?.trim() || params.incomingBundle.meta.id;
  const existingTarget = params.existingClasses.find(
    (c) => c.meta.id === resolvedTargetId
  );

  const normalizedIncoming: ClassBundle = {
    ...params.incomingBundle,
    meta: {
      ...params.incomingBundle.meta,
      id: resolvedTargetId,
      assignedTeacherUsernames:
        params.incomingBundle.meta.assignedTeacherUsernames?.length
          ? params.incomingBundle.meta.assignedTeacherUsernames
          : existingTarget?.meta.assignedTeacherUsernames ?? [],
      assignedTeacherEmails:
        params.incomingBundle.meta.assignedTeacherEmails?.length
          ? params.incomingBundle.meta.assignedTeacherEmails
          : existingTarget?.meta.assignedTeacherEmails ?? [],
      updatedAt: nowIso,
    },
  };

  let nextBundle: ClassBundle;
  if (params.mode === 'smart_merge' && existingTarget) {
    nextBundle = mergeClassBundlesSmart(existingTarget, normalizedIncoming);
    nextBundle = {
      ...nextBundle,
      meta: {
        ...nextBundle.meta,
        id: resolvedTargetId,
        updatedAt: nowIso,
      },
    };
  } else {
    nextBundle = normalizedIncoming;
  }

  let found = false;
  const updatedList = params.existingClasses.map((cls) => {
    if (cls.meta.id !== resolvedTargetId) return cls;
    found = true;
    return nextBundle;
  });

  if (!found) {
    updatedList.push(nextBundle);
  }

  const finalClasses = Array.isArray(params.teacherAccounts)
    ? syncAssignedTeachersAcrossClasses(updatedList, params.teacherAccounts)
    : updatedList;

  return {
    classes: finalClasses,
    restoredClassId: resolvedTargetId,
  };
}

export function classifyDriveBackupFile(
  file: DriveFileInfo,
  classes: ClassBundle[]
): {
  kind:
    | 'all_classes_sheet'
    | 'all_classes_json'
    | 'single_class_sheet'
    | 'single_class_json';
  matchedClassId: string | null;
  matchedClassName: string | null;
} {
  const isSheet = file.mimeType === 'application/vnd.google-apps.spreadsheet';
  const props = file.appProperties ?? {};
  const lowerName = (file.name || '').toLowerCase();

  let matchedClass: ClassBundle | undefined;
  if (props.classId) {
    matchedClass = classes.find((c) => c.meta.id === props.classId);
  }
  if (!matchedClass && props.autoScope?.startsWith('class_')) {
    const scopeId = props.autoScope.slice('class_'.length);
    matchedClass = classes.find((c) => c.meta.id === scopeId);
  }
  if (!matchedClass) {
    const sortedByLen = [...classes].sort(
      (a, b) => b.meta.name.length - a.meta.name.length
    );
    matchedClass = sortedByLen.find((c) => {
      const slug = buildClassBackupSlug(c.meta.name).toLowerCase();
      const plain = c.meta.name.trim().toLowerCase();
      return (
        (plain.length > 0 && lowerName.includes(plain)) ||
        (slug.length > 0 && lowerName.includes(slug))
      );
    });
  }

  const isMultiClass =
    props.kind === 'all_classes_database' ||
    props.autoScope === 'admin' ||
    Number(props.classCount || 0) > 1 ||
    lowerName.includes('database lengkap') ||
    lowerName.includes('admin_backup') ||
    lowerName.includes('semua kelas') ||
    lowerName.includes('autobackup_semuakelas');

  if (isSheet) {
    return {
      kind: isMultiClass && !props.classId ? 'all_classes_sheet' : 'single_class_sheet',
      matchedClassId: matchedClass?.meta.id ?? (props.classId || null),
      matchedClassName: matchedClass?.meta.name ?? null,
    };
  }

  return {
    kind:
      isMultiClass || (!props.classId && !matchedClass)
        ? 'all_classes_json'
        : 'single_class_json',
    matchedClassId: matchedClass?.meta.id ?? (props.classId || null),
    matchedClassName: matchedClass?.meta.name ?? null,
  };
}
