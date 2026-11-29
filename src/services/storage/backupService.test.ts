import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CustomList, Task } from '../../types';
import { defaultBackupService } from './backupService';

(globalThis as Record<string, unknown>).__DEV__ = false;

const {
  mockWrite,
  mockCreate,
  mockCreateFile,
  mockPickDirectoryAsync,
  mockSharingIsAvailable,
  mockShareAsync,
} = vi.hoisted(() => {
  const write = vi.fn();
  const create = vi.fn();
  const createFile = vi.fn((name: string, mimeType: string | null) => ({
    uri: `content://picked/${name}`,
    mimeType,
    write,
  }));
  const pickDirectoryAsync = vi.fn();
  const sharingIsAvailable = vi.fn(async () => true);
  const shareAsync = vi.fn(async (_uri: string, _options?: Record<string, unknown>) => {});
  return {
    mockWrite: write,
    mockCreate: create,
    mockCreateFile: createFile,
    mockPickDirectoryAsync: pickDirectoryAsync,
    mockSharingIsAvailable: sharingIsAvailable,
    mockShareAsync: shareAsync,
  };
});

vi.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = `file:///cache/${parts.map(String).join('/')}`;
    }
    create = mockCreate;
    write = mockWrite;
    text = vi.fn(async () => '{}');
  }

  class MockDirectory {
    static pickDirectoryAsync = mockPickDirectoryAsync;
    createFile = mockCreateFile;
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { cache: 'cache' },
  };
});

vi.mock('expo-sharing', () => ({
  isAvailableAsync: mockSharingIsAvailable,
  shareAsync: mockShareAsync,
}));

vi.mock('expo-document-picker', () => ({
  getDocumentAsync: vi.fn(async () => ({ canceled: true, assets: null })),
}));

const sampleTasks: Task[] = [
  {
    id: 't-1',
    title: 'Write weekly notes',
    date: '2026-11-30',
    recurrence: 'none',
    completedDates: [],
  },
];

const sampleLists: CustomList[] = [
  {
    id: 'l-1',
    title: 'Groceries',
    items: [{ id: 'i-1', text: 'Green tea', completed: false }],
  },
];

describe('BackupService export modes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSharingIsAvailable.mockResolvedValue(true);
    mockPickDirectoryAsync.mockResolvedValue({
      createFile: mockCreateFile,
    });
  });

  it('saves backup directly to picked SAF directory and returns saved', async () => {
    const result = await defaultBackupService.exportBackup(sampleTasks, sampleLists, 'save');

    expect(result).toBe('saved');
    expect(mockPickDirectoryAsync).toHaveBeenCalledTimes(1);
    expect(mockCreateFile).toHaveBeenCalledWith(
      expect.stringMatching(/^kanso_backup_\d{8}_\d{6}\.json$/),
      'application/json'
    );
    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockWrite.mock.calls[0][0]).toContain('Write weekly notes');
    expect(mockShareAsync).not.toHaveBeenCalled();
  });

  it('returns cancelled without throwing when user cancels SAF directory picker', async () => {
    mockPickDirectoryAsync.mockRejectedValueOnce(
      new Error('The file picker was cancelled by the user')
    );

    const result = await defaultBackupService.exportICS(sampleTasks, 'save');

    expect(result).toBe('cancelled');
    expect(mockCreateFile).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('rethrows non-cancellation errors during SAF directory save', async () => {
    mockPickDirectoryAsync.mockRejectedValueOnce(new Error('Disk full'));

    await expect(defaultBackupService.exportMarkdown(sampleTasks, 'save')).rejects.toThrow(
      'Disk full'
    );
  });

  it('shares via expo-sharing in share mode and returns shared', async () => {
    const result = await defaultBackupService.exportMarkdown(sampleTasks, 'share');

    expect(result).toBe('shared');
    expect(mockPickDirectoryAsync).not.toHaveBeenCalled();
    expect(mockCreate).toHaveBeenCalledWith({ overwrite: true });
    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(mockShareAsync).toHaveBeenCalledTimes(1);
    expect(mockShareAsync.mock.calls[0][1]).toMatchObject({
      mimeType: 'text/markdown',
    });
  });

  it('throws when sharing is unavailable in share mode', async () => {
    mockSharingIsAvailable.mockResolvedValueOnce(false);

    await expect(defaultBackupService.exportBackup(sampleTasks, sampleLists, 'share')).rejects.toThrow(
      'Sharing is not available'
    );
  });
});
