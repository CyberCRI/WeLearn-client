import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloadPendingSyllabus,
  dropExpiredPendingSyllabus,
  exportSyllabus,
  PENDING_SYLLABUS_KEY,
  PENDING_SYLLABUS_MAX_AGE_MS,
  type SyllabusExport
} from '@/features/syllabus/utils/syllabusDownload';
import { planComplete, type CompleteLabels } from '@/features/syllabus/utils/completeSyllabus';
import type { AppendixLabels } from '@/features/syllabus/utils/pedagogicalAppendix';
import { convertMarkdownToDocx, downloadDocx } from '@/features/syllabus/utils/md-to-docx';
import { basePostAxios } from '@/api/requests';
import { track } from '@/utils/analytics';
import { getFromStorage, saveToStorage } from '@/utils/storage';
import type { CourseToUpdate } from '@/types';
import { approvedChange } from '@/features/syllabus/__tests__/coursePathFixtures';

vi.mock('@/features/syllabus/utils/md-to-docx', () => ({
  convertMarkdownToDocx: vi.fn(),
  downloadDocx: vi.fn()
}));
vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));
vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));
const auth = vi.hoisted(() => ({ isGuest: false, askToSignUp: vi.fn() }));
vi.mock('@/features/user/stores/auth', () => ({ useAuthStore: () => auth }));

const COURSE: CourseToUpdate = {
  title: 'Gestion',
  discipline: null,
  level: null,
  overview: null,
  topics: [{ title: 'Stratégie', subtopics: [], source: 'CM2 « Stratégie »' }],
  objectives: [],
  competencies: [],
  sessions: []
};
const CHANGE = approvedChange(1, {
  placement: 'Stratégie',
  guidance: { learning: 'Comparer.', greencomp: null, teaching: null, check: null }
});
const LABELS = {
  title: 'Syllabus',
  note: 'Note.',
  change: 'Modification',
  sources: 'Sources',
  toPlace: 'À placer',
  toPlaceNote: 'À placer.',
  kinds: { objective: 'O', topic: 'T', teaching: 'E', assessment: 'A' }
} satisfies CompleteLabels;
const APPENDIX = {
  ...LABELS,
  title: 'Annexe',
  learning: 'Apprentissage',
  greencomp: 'GreenComp',
  teaching: 'Idée',
  check: 'Vérifier',
  greencompNames: {}
} satisfies AppendixLabels;

const MARKDOWN: SyllabusExport = {
  kind: 'markdown',
  fileName: 'syllabus.docx',
  markdown: '# Course',
  appendix: null
};
const COMPLETE: SyllabusExport = {
  kind: 'complete',
  fileName: 'Gestion-complet.docx',
  plan: planComplete(['CONTENU', 'CM2 « Stratégie »'].join('\n'), COURSE, [CHANGE]),
  labels: LABELS,
  appendix: null
};

describe('syllabus downloads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    localStorage.clear();
    auth.isGuest = false;
    vi.mocked(convertMarkdownToDocx).mockResolvedValue(new Blob(['docx']));
  });

  it('saves a markdown syllabus under its name, then counts the download', async () => {
    expect(await exportSyllabus(MARKDOWN)).toBe(true);
    expect(convertMarkdownToDocx).toHaveBeenCalledWith('# Course');
    expect(downloadDocx).toHaveBeenCalledWith(expect.any(Blob), 'syllabus.docx');
    expect(track).toHaveBeenCalledWith('Syllabus Downloaded', {});
    expect(basePostAxios).toHaveBeenCalledWith('/metric/syllabus_downloaded');
  });

  it('writes the complete syllabus itself, and the appendix after a markdown one', async () => {
    await exportSyllabus(COMPLETE);
    expect(convertMarkdownToDocx).not.toHaveBeenCalled();
    expect(vi.mocked(downloadDocx).mock.calls[0][0].size).toBeGreaterThan(1000);

    await exportSyllabus({ ...MARKDOWN, appendix: { changes: [CHANGE], labels: APPENDIX } });
    const markdown = vi.mocked(convertMarkdownToDocx).mock.calls[0][0];
    expect(markdown.startsWith('# Course')).toBe(true);
    expect(markdown).toContain('- Apprentissage : Comparer.');
  });

  it('counts nothing when the file could not be made, and still saves when the count fails', async () => {
    vi.mocked(convertMarkdownToDocx).mockRejectedValueOnce(new Error('docx'));
    expect(await exportSyllabus(MARKDOWN)).toBe(false);
    expect(downloadDocx).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();

    vi.mocked(basePostAxios).mockRejectedValueOnce(new Error('network'));
    expect(await exportSyllabus(MARKDOWN)).toBe(true);
    expect(downloadDocx).toHaveBeenCalledOnce();
  });

  it('asks a guest to sign up, the syllabus kept for right after', async () => {
    auth.isGuest = true;
    expect(await exportSyllabus(COMPLETE)).toBe(true);
    expect(downloadDocx).not.toHaveBeenCalled();
    expect(auth.askToSignUp).toHaveBeenCalledWith('download');
    expect(getFromStorage(PENDING_SYLLABUS_KEY)).toMatchObject({
      savedAt: expect.any(String),
      syllabus: { kind: 'complete', fileName: 'Gestion-complet.docx' }
    });
  });

  it('downloads the kept syllabus once signed in, only once, and keeps it on a failure', async () => {
    auth.isGuest = true;
    await exportSyllabus(MARKDOWN);
    await downloadPendingSyllabus();
    expect(downloadDocx).not.toHaveBeenCalled();

    auth.isGuest = false;
    vi.mocked(convertMarkdownToDocx).mockRejectedValueOnce(new Error('docx'));
    await downloadPendingSyllabus();
    expect(getFromStorage(PENDING_SYLLABUS_KEY).syllabus).toEqual(MARKDOWN);

    await downloadPendingSyllabus();
    await downloadPendingSyllabus();
    expect(downloadDocx).toHaveBeenCalledOnce();
    expect(getFromStorage(PENDING_SYLLABUS_KEY)).toBeNull();
  });

  describe('after a day', () => {
    const HOUR = 60 * 60 * 1000;
    const savedHoursAgo = (hours: number) =>
      saveToStorage(PENDING_SYLLABUS_KEY, {
        savedAt: new Date(Date.now() - hours * HOUR).toISOString(),
        syllabus: MARKDOWN
      });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('downloads a syllabus kept less than a day ago', async () => {
      savedHoursAgo(23);
      await downloadPendingSyllabus();
      expect(downloadDocx).toHaveBeenCalledOnce();
    });

    it('drops a syllabus kept for more than a day instead of downloading it', async () => {
      savedHoursAgo(25);
      await downloadPendingSyllabus();
      expect(downloadDocx).not.toHaveBeenCalled();
      expect(getFromStorage(PENDING_SYLLABUS_KEY)).toBeNull();
    });

    it('drops it at boot even for a guest who never logs in', async () => {
      vi.useFakeTimers();
      auth.isGuest = true;
      await exportSyllabus(MARKDOWN);

      dropExpiredPendingSyllabus();
      expect(getFromStorage(PENDING_SYLLABUS_KEY)).not.toBeNull();

      vi.advanceTimersByTime(PENDING_SYLLABUS_MAX_AGE_MS + 1);
      dropExpiredPendingSyllabus();
      expect(getFromStorage(PENDING_SYLLABUS_KEY)).toBeNull();
    });

    // older versions kept the syllabus alone, without a date
    it.each([
      ['the undated format of older versions', MARKDOWN],
      ['a date that cannot be read', { savedAt: 'yesterday', syllabus: MARKDOWN }],
      ['something else', { savedAt: new Date().toISOString(), syllabus: { kind: 'markdown' } }]
    ])('drops %s without downloading it', async (_, value) => {
      saveToStorage(PENDING_SYLLABUS_KEY, value);
      await downloadPendingSyllabus();
      expect(downloadDocx).not.toHaveBeenCalled();
      expect(getFromStorage(PENDING_SYLLABUS_KEY)).toBeNull();
    });
  });

  it('still asks a guest to sign up when the storage refuses the syllabus', async () => {
    auth.isGuest = true;
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new Error('QuotaExceededError');
    });
    expect(await exportSyllabus(MARKDOWN)).toBe(true);
    expect(auth.askToSignUp).toHaveBeenCalledWith('download');
    setItem.mockRestore();
  });
});
