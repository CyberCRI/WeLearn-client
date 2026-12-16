import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useSyllabusExport } from '@/features/syllabus/composables/useSyllabusExport';
import { useSyllabusEvalStore } from '@/features/syllabus/stores/syllabusEval';
import { exportSyllabus, type SyllabusExport } from '@/features/syllabus/utils/syllabusDownload';
import { track } from '@/utils/analytics';
import {
  proposal,
  seedAccepted,
  seedCourse,
  seedReading,
  WHOLE_TEXT
} from '@/features/syllabus/__tests__/coursePathFixtures';

vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));
vi.mock('@/features/syllabus/utils/syllabusDownload', () => ({ exportSyllabus: vi.fn() }));
vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

const TOPIC = proposal({ kind: 'topic', original: 'GDP', suggested: 'Add the footprint.' });
const NOTED = proposal({
  kind: 'teaching',
  original: 'GDP',
  suggested: 'Compare indicators in class.',
  guidance: {
    learning: 'Compare indicators.',
    greencomp: { id: 'systems_thinking', how: 'Links economy and nature.' },
    teaching: null,
    check: null
  }
});
const lastExport = () => vi.mocked(exportSyllabus).mock.calls.at(-1)?.[0] as SyllabusExport;

describe('useSyllabusExport', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    vi.mocked(exportSyllabus).mockResolvedValue(true);
    const course = seedCourse();
    course.teachingContext.title = 'Macro économie 101';
  });

  it('offers the complete syllabus when the whole text was read and nothing is lost', async () => {
    seedReading();
    seedAccepted(TOPIC);
    const syllabus = useSyllabusExport();
    expect(syllabus.isCompleteReady.value).toBe(true);
    expect(syllabus.completePlan.value?.toPlace).toEqual([]);

    await syllabus.exportWord('complete', false);
    expect(lastExport()).toMatchObject({
      kind: 'complete',
      fileName: 'Macro-économie-101-complet-mis-a-jour.docx'
    });
    expect(syllabus.hasExportError.value).toBe(false);
  });

  it('falls back to the outline when the text was cut, or is not there', async () => {
    seedReading(WHOLE_TEXT, true);
    seedAccepted(TOPIC);
    const syllabus = useSyllabusExport();
    expect(syllabus.isCompleteReady.value).toBe(false);

    // asked for the complete one, the outline is what can be made
    await syllabus.exportWord('complete', false);
    expect(lastExport()).toMatchObject({
      kind: 'markdown',
      fileName: 'Macro-économie-101-mis-a-jour.docx'
    });
    expect((lastExport() as { markdown: string }).markdown).toContain('Add the footprint.');
  });

  it('says when the word file could not be made', async () => {
    seedAccepted(TOPIC);
    vi.mocked(exportSyllabus).mockResolvedValueOnce(false);
    const syllabus = useSyllabusExport();
    await syllabus.exportWord('outline', false);
    expect(syllabus.hasExportError.value).toBe(true);
    expect(syllabus.isExporting.value).toBe(false);

    // an unexpected failure ends the same way, the button usable again
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(exportSyllabus).mockRejectedValueOnce(new Error('docx'));
    await syllabus.exportWord('outline', false);
    expect(syllabus.hasExportError.value).toBe(true);
    expect(syllabus.isExporting.value).toBe(false);
  });

  it('adds the pedagogical appendix only when asked, and only when a change has notes', async () => {
    seedAccepted(TOPIC);
    const syllabus = useSyllabusExport();
    expect(syllabus.hasNotes.value).toBe(false);

    seedAccepted(TOPIC, NOTED);
    expect(syllabus.hasNotes.value).toBe(true);
    await syllabus.exportWord('outline', false);
    expect(lastExport().appendix).toBeNull();
    await syllabus.exportWord('outline', true);
    expect(lastExport().appendix?.changes).toHaveLength(2);
    // only the competences cited, named in the syllabus's language
    expect(Object.keys(lastExport().appendix?.labels.greencompNames || {})).toEqual([
      'systems_thinking'
    ]);
  });

  it('copies the changes as text, and says when the copy failed', async () => {
    seedAccepted(TOPIC);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const syllabus = useSyllabusExport();

    await syllabus.copyChanges();
    expect(writeText.mock.calls[0][0]).toContain('Add the footprint.');
    expect(syllabus.isCopied.value).toBe(true);

    writeText.mockRejectedValueOnce(new Error('denied'));
    await syllabus.copyChanges();
    expect(syllabus.hasCopyError.value).toBe(true);
  });

  it('shows "copied" for 2 seconds after the last copy', async () => {
    vi.useFakeTimers();
    seedAccepted(TOPIC);
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    const syllabus = useSyllabusExport();

    await syllabus.copyChanges();
    vi.advanceTimersByTime(1500);
    await syllabus.copyChanges();
    vi.advanceTimersByTime(1500);
    expect(syllabus.isCopied.value).toBe(true);
    vi.advanceTimersByTime(500);
    expect(syllabus.isCopied.value).toBe(false);
    vi.useRealTimers();
  });

  it('counts the export asked: changes, appendix and the document made', async () => {
    seedReading(WHOLE_TEXT, true);
    seedAccepted(TOPIC, NOTED);
    const syllabus = useSyllabusExport();

    // the complete one asked, the outline made
    await syllabus.exportWord('complete', true);

    expect(track).toHaveBeenCalledWith('Updated Syllabus Exported', {
      changesCount: 2,
      hasAppendix: true,
      document: 'outline'
    });
  });

  it('offers the self-evaluation once the word file is downloaded, not when it failed', async () => {
    seedAccepted(TOPIC);
    const offerPost = vi.spyOn(useSyllabusEvalStore(), 'offerPost');
    const syllabus = useSyllabusExport();

    vi.mocked(exportSyllabus).mockResolvedValueOnce(false);
    await syllabus.exportWord('outline', false);
    expect(offerPost).not.toHaveBeenCalled();

    await syllabus.exportWord('outline', false);
    expect(offerPost).toHaveBeenCalledOnce();
  });
});
