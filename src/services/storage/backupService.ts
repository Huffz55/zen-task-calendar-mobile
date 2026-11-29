import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { format } from 'date-fns';
import { Task, CustomList, BackupPayload } from '../../types';
import {
  validateTask,
  validateCustomList,
  safeJsonParse,
  MAX_BACKUP_BYTES,
  MAX_TASKS_LIMIT,
  MAX_LISTS_LIMIT,
} from '../validation/validator';
import { generateICSContent, generateMarkdownContent } from '../../utils/zenExport';
import { getActiveLanguage, translate } from '../../i18n';

export type ExportDeliveryMode = 'save' | 'share';
export type ExportResult = 'saved' | 'shared' | 'cancelled';

export function isPickerCancelledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; message?: unknown; name?: unknown };
  const text = [candidate.code, candidate.name, candidate.message]
    .filter((part): part is string => typeof part === 'string')
    .join(' ');
  return /cancel/i.test(text);
}

interface ExportFileParams {
  content: string;
  filename: string;
  mimeType: string;
  dialogTitle: string;
  uti: string;
  mode: ExportDeliveryMode;
}

class BackupService {
  private async deliverExportFile({
    content,
    filename,
    mimeType,
    dialogTitle,
    uti,
    mode,
  }: ExportFileParams): Promise<ExportResult> {
    if (mode === 'save') {
      let directory: Directory;
      try {
        directory = await Directory.pickDirectoryAsync();
      } catch (err) {
        if (isPickerCancelledError(err)) {
          return 'cancelled';
        }
        throw err;
      }

      if (!directory) {
        return 'cancelled';
      }

      const targetFile = directory.createFile(filename, mimeType);
      targetFile.write(content);
      return 'saved';
    }

    const file = new File(Paths.cache, filename);
    file.create({ overwrite: true });
    file.write(content);

    const isAvailable = await Sharing.isAvailableAsync();
    if (!isAvailable) {
      throw new Error('Sharing is not available on this device');
    }

    await Sharing.shareAsync(file.uri, {
      mimeType,
      dialogTitle,
      UTI: uti,
    });
    return 'shared';
  }

  async exportICS(tasks: Task[], mode: ExportDeliveryMode = 'share'): Promise<ExportResult> {
    try {
      const icsStr = generateICSContent(tasks);
      const filename = `kanso_calendar_${format(new Date(), 'yyyyMMdd_HHmmss')}.ics`;
      return await this.deliverExportFile({
        content: icsStr,
        filename,
        mimeType: 'text/calendar',
        dialogTitle: translate(getActiveLanguage(), 'exportModal.shareIcsTitle'),
        uti: 'public.calendar',
        mode,
      });
    } catch (e) {
      if (__DEV__) console.warn('Failed to export ICS', e);
      throw e;
    }
  }

  async exportMarkdown(tasks: Task[], mode: ExportDeliveryMode = 'share'): Promise<ExportResult> {
    try {
      const mdStr = generateMarkdownContent(tasks);
      const filename = `kanso_tasks_${format(new Date(), 'yyyyMMdd_HHmmss')}.md`;
      return await this.deliverExportFile({
        content: mdStr,
        filename,
        mimeType: 'text/markdown',
        dialogTitle: translate(getActiveLanguage(), 'exportModal.shareMdTitle'),
        uti: 'net.daringfireball.markdown',
        mode,
      });
    } catch (e) {
      if (__DEV__) console.warn('Failed to export Markdown', e);
      throw e;
    }
  }

  async exportBackup(
    tasks: Task[],
    lists: CustomList[],
    mode: ExportDeliveryMode = 'share'
  ): Promise<ExportResult> {
    try {
      const payload: BackupPayload = {
        tasks,
        lists,
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
      };

      const jsonStr = JSON.stringify(payload, null, 2);
      const filename = `kanso_backup_${format(new Date(), 'yyyyMMdd_HHmmss')}.json`;
      return await this.deliverExportFile({
        content: jsonStr,
        filename,
        mimeType: 'application/json',
        dialogTitle: translate(getActiveLanguage(), 'exportModal.shareBackupTitle'),
        uti: 'public.json',
        mode,
      });
    } catch (e) {
      if (__DEV__) console.warn('Failed to export backup', e);
      throw e;
    }
  }

  async importBackup(): Promise<{ tasks: Task[]; lists: CustomList[] } | null> {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: ['application/json', 'text/json', '*/*'],
      });

      if (res.canceled || !res.assets || res.assets.length === 0) {
        return null;
      }

      const pickedAsset = res.assets[0];
      if (typeof pickedAsset.size === 'number' && pickedAsset.size > MAX_BACKUP_BYTES) {
        throw new Error('Backup file exceeds maximum allowed size (5 MB)');
      }

      const file = new File(pickedAsset.uri);
      const rawText = await file.text();
      if (rawText.length > MAX_BACKUP_BYTES) {
        throw new Error('Backup content exceeds maximum allowed size (5 MB)');
      }

      const parsed = safeJsonParse<unknown>(rawText, MAX_BACKUP_BYTES);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Invalid backup file format');
      }

      const validTasks: Task[] = [];
      const validLists: CustomList[] = [];

      if (Array.isArray(parsed)) {
        for (const t of parsed.slice(0, MAX_TASKS_LIMIT)) {
          const validated = validateTask(t);
          if (validated) validTasks.push(validated);
        }
      } else {
        const candidate = parsed as Record<string, unknown>;
        const rawTasks = Array.isArray(candidate.tasks) ? candidate.tasks.slice(0, MAX_TASKS_LIMIT) : [];
        const rawLists = Array.isArray(candidate.lists) ? candidate.lists.slice(0, MAX_LISTS_LIMIT) : [];

        for (const t of rawTasks) {
          const validated = validateTask(t);
          if (validated) validTasks.push(validated);
        }

        for (const l of rawLists) {
          const validated = validateCustomList(l);
          if (validated) validLists.push(validated);
        }
      }

      return {
        tasks: validTasks,
        lists: validLists,
      };
    } catch (e) {
      if (__DEV__) console.warn('Failed to import backup', e);
      throw e;
    }
  }
}

export const defaultBackupService = new BackupService();
