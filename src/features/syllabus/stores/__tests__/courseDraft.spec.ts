import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { useCourseDraftStore } from '../courseDraft';
import { useConnectionsStore } from '../connections';
import { useCourseStore } from '../course';
import { useTutorStore } from '../tutor';
import {
  DRAFT_KEY,
  readStoredDraft,
  type SyllabusDraft
} from '@/features/syllabus/utils/courseDraft';
import { getFromStorage } from '@/utils/storage';
import {
  development,
  proposal,
  seedAccepted,
  seedCourse,
  seedReading
} from '@/features/syllabus/__tests__/coursePathFixtures';
import type { ConfirmedCourse } from '@/types';

vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));
vi.mock('@/api/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/user')>()),
  getGuestQuota: vi.fn()
}));
const auth = vi.hoisted(() => ({ isAuthenticated: true, isGuest: false, askToSignUp: vi.fn() }));
vi.mock('@/features/user/stores/auth', () => ({ useAuthStore: () => auth }));

const CONFIRMED = { title: 'Macroeconomics' } as ConfirmedCourse;

// a logged-in teacher on screen 3 of the existing course path, one change accepted
const seedWork = () => {
  useTutorStore().path = 'existing';
  seedReading();
  const course = seedCourse();
  course.teachingContext.title = 'Macroeconomics';
  course.step = 3;
  const connections = seedAccepted(proposal());
  connections.status = 'ready';
  connections.confirmedFor = CONFIRMED;
  return { course, connections };
};

const stored = () => getFromStorage(DRAFT_KEY) as SyllabusDraft;

describe('course draft store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    auth.isAuthenticated = true;
    setActivePinia(createPinia());
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('once kept, saves each change shortly after', async () => {
    const { course } = seedWork();
    const draft = useCourseDraftStore();
    expect(draft.isSavable).toBe(true);
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();

    draft.keep();
    expect(draft.isOn).toBe(true);
    expect(stored().course.step).toBe(3);
    expect(stored().course.reading?.text).toBe(course.reading?.text);
    expect(draft.savedAt).toBe(stored().savedAt);

    course.teachingContext.title = 'Macro 101';
    await nextTick();
    expect(stored().course.teachingContext.title).toBe('Macroeconomics');
    vi.advanceTimersByTime(1000);
    expect(stored().course.teachingContext.title).toBe('Macro 101');
  });

  it('keeps no draft for a guest, nor offers one', () => {
    auth.isAuthenticated = false;
    seedWork();
    const draft = useCourseDraftStore();
    expect(draft.isSavable).toBe(false);

    draft.keep();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('resumes a kept draft: the course and its connections, on the same screen', () => {
    seedWork();
    useCourseDraftStore().keep();

    // a new visit
    setActivePinia(createPinia());
    const draft = useCourseDraftStore();
    draft.check();
    expect(draft.found?.course.teachingContext.title).toBe('Macroeconomics');

    expect(draft.restore()).toBe(true);
    const course = useCourseStore();
    const connections = useConnectionsStore();
    expect(useTutorStore().path).toBe('existing');
    expect(course.step).toBe(3);
    expect(course.teachingContext.title).toBe('Macroeconomics');
    expect(course.courseTopics.map((topic) => topic.value)).toEqual(['GDP']);
    expect(connections.acceptedChanges).toHaveLength(1);
    expect(connections.isFor(CONFIRMED)).toBe(true);
    expect(draft.isOn).toBe(true);
    expect(draft.found).toBeNull();
  });

  it('drops the calls that were running: a change being written, an idea not judged', () => {
    const { connections } = seedWork();
    connections.status = 'searching';
    connections.connections[0].development = development({ status: 'thinking', proposal: null });
    useCourseDraftStore().keep();

    setActivePinia(createPinia());
    const draft = useCourseDraftStore();
    draft.check();
    draft.restore();

    const restored = useConnectionsStore();
    expect(restored.status).toBe('ready');
    expect(restored.connections[0].development).toBeNull();
    // never judged: shown as unchecked, to check again
    expect(restored.connections[0].hasCheckFailed).toBe(true);
  });

  it('refuses a draft whose syllabus text does not match, and says so', () => {
    seedWork();
    useCourseDraftStore().keep();
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...stored(), text: '3:abc' }));

    setActivePinia(createPinia());
    const draft = useCourseDraftStore();
    draft.check();

    expect(draft.restore()).toBe(false);
    expect(draft.isUnusable).toBe(true);
    expect(useTutorStore().path).toBeNull();
    expect(useCourseStore().reading).toBeNull();
  });

  it('saves on its own once a course is read by a logged-in teacher', async () => {
    const draft = useCourseDraftStore();
    seedWork();
    await nextTick();

    expect(draft.isOn).toBe(true);
    expect(stored().course.teachingContext.title).toBe('Macroeconomics');
  });

  it('follows the new course when another course is read', async () => {
    const { course } = seedWork();
    const draft = useCourseDraftStore();
    draft.keep();

    seedReading('Another syllabus');
    course.teachingContext.title = 'Another course';
    await nextTick();
    vi.advanceTimersByTime(1000);

    expect(draft.isOn).toBe(true);
    expect(stored().course.reading?.text).toBe('Another syllabus');
    expect(stored().course.teachingContext.title).toBe('Another course');
  });

  it('saves nothing on its own once removed, until another course is read', async () => {
    const draft = useCourseDraftStore();
    const { course } = seedWork();
    await nextTick();
    expect(draft.isOn).toBe(true);

    draft.discard();
    course.step = 2;
    await nextTick();
    course.step = 3;
    await nextTick();
    vi.advanceTimersByTime(1000);
    expect(draft.isOn).toBe(false);
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();

    seedReading('Another syllabus');
    await nextTick();
    expect(draft.isOn).toBe(true);
    expect(stored().course.reading?.text).toBe('Another syllabus');
  });

  it('does not replace a draft found on opening the page that was not resumed yet', async () => {
    seedWork();
    useCourseDraftStore().keep();

    // a new visit: the draft is offered, and a new course is read meanwhile
    setActivePinia(createPinia());
    const draft = useCourseDraftStore();
    draft.check();
    expect(draft.found).not.toBeNull();
    const { course } = seedWork();
    course.teachingContext.title = 'Another course';
    await nextTick();
    vi.advanceTimersByTime(1000);

    expect(draft.isOn).toBe(false);
    expect(stored().course.teachingContext.title).toBe('Macroeconomics');
  });

  it('saves a pending change at once when the page is left', async () => {
    const { course } = seedWork();
    const draft = useCourseDraftStore();
    draft.keep();

    course.teachingContext.title = 'Changed just before leaving';
    await nextTick();
    window.dispatchEvent(new Event('pagehide'));

    expect(stored().course.teachingContext.title).toBe('Changed just before leaving');
  });

  it('starts a new syllabus without the draft, or removes it', () => {
    seedWork();
    useCourseDraftStore().keep();
    setActivePinia(createPinia());
    const draft = useCourseDraftStore();

    draft.check();
    draft.startNew();
    expect(draft.found).toBeNull();
    expect(readStoredDraft().state).toBe('found');

    draft.check();
    draft.discard();
    expect(draft.found).toBeNull();
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('says when this browser cannot keep a draft', () => {
    seedWork();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const draft = useCourseDraftStore();

    draft.keep();

    expect(draft.problem).toBe('unavailable');
    expect(draft.isOn).toBe(false);
    vi.mocked(Storage.prototype.setItem).mockRestore();
  });
});
