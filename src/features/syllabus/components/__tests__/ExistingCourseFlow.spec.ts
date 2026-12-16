import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import ExistingCourseFlow from '@/features/syllabus/components/ExistingCourseFlow.vue';
import CourseUpload from '@/features/syllabus/components/CourseUpload.vue';
import ReadingProgress from '@/features/syllabus/components/ReadingProgress.vue';
import CourseReview from '@/features/syllabus/components/review/CourseReview.vue';
import SustainabilityAdditions from '@/features/syllabus/components/SustainabilityAdditions.vue';
import TutorStepsBar from '@/features/syllabus/components/TutorStepsBar.vue';
import UpdatedSyllabus from '@/features/syllabus/components/updated/UpdatedSyllabus.vue';
import { useCourseStore } from '@/features/syllabus/stores/course';
import AutoEvaluationEnd from '@/components/learn/discipline/AutoEvaluationEnd.vue';
import { useSyllabusEvalStore } from '@/features/syllabus/stores/syllabusEval';
import { scrollToAnchor } from '@/utils/navigation';
import type { CourseReadResponse } from '@/types';
import i18n from '@/localisation/i18n';
import { useCourseDraftStore } from '@/features/syllabus/stores/courseDraft';

const { t } = i18n.global;

// the form under the final syllabus is scrolled into view; the wrapper isn't in the document
vi.mock('@/utils/navigation', () => ({ scrollToAnchor: vi.fn() }));

// the connections are asked for on screen 3; they never answer here
vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn(() => new Promise(() => {}))
}));
vi.mock('@/api/user', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/user')>()),
  getGuestQuota: vi.fn()
}));

const READ = {
  text: 'Ecology',
  is_text_truncated: false,
  is_partial: false,
  reading: { title: 'Ecology', courses_found: [], objectives: [], topics: [], sessions: [] }
} as unknown as CourseReadResponse;
const pdf = new File(['x'], 'syllabus.pdf', { type: 'application/pdf' });

describe('ExistingCourseFlow', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('starts on the upload of the course', () => {
    const wrapper = mount(ExistingCourseFlow);
    expect(wrapper.findComponent(CourseUpload).exists()).toBe(true);
    expect(wrapper.find('#target-2').exists()).toBe(false);
  });

  it('says the syllabus is written by an AI', () => {
    const wrapper = mount(ExistingCourseFlow);
    expect(wrapper.find('[data-testid="ai-generated-notice"]').text()).toBe('aiNotice.syllabus');
  });

  it('shows the progress while WeLearn reads, and cancels it', async () => {
    const course = useCourseStore();
    course.setFile(pdf);
    course.phase = 'reading';
    const cancel = vi.spyOn(course, 'cancelReading');
    const wrapper = mount(ExistingCourseFlow);

    const progress = wrapper.findComponent(ReadingProgress);
    expect(progress.props('fileName')).toBe('syllabus.pdf');
    expect(progress.props('phase')).toBe('reading');
    expect(wrapper.findComponent(CourseUpload).exists()).toBe(false);
    progress.vm.$emit('cancel');
    expect(cancel).toHaveBeenCalled();
  });

  it('folds the upload once the course is read, and can go back to it', async () => {
    const course = useCourseStore();
    course.setFile(pdf);
    course.reading = READ;
    // the name of the file read, kept with a draft
    course.fileName = 'syllabus.pdf';
    course.setStep(2);
    const wrapper = mount(ExistingCourseFlow);

    expect(wrapper.find('[data-testid="course-recap"] .recap-label').text()).toBe(
      t('tutor.steps.course')
    );
    expect(wrapper.find('[data-testid="course-recap"]').text()).toContain('syllabus.pdf');
    expect(wrapper.findComponent(CourseReview).exists()).toBe(true);

    await wrapper.find('[data-testid="course-recap"] [data-testid="recap-edit"]').trigger('click');
    expect(course.step).toBe(1);
    expect(wrapper.findComponent(CourseUpload).exists()).toBe(true);
  });

  it('folds the confirmed course into a recap, reopened from it or from the step bar', async () => {
    const course = useCourseStore();
    course.setFile(pdf);
    course.reading = READ;
    course.teachingContext = { ...course.teachingContext, title: 'Ecology' };
    course.courseTopics = [{ value: 'Soils', origin: 'extracted' }];
    course.setStep(3);
    const wrapper = mount(ExistingCourseFlow);

    const recap = wrapper.find('[data-testid="review-recap"]');
    expect(recap.text()).toContain('Ecology');
    expect(recap.find('.recap-label').text()).toBe(t('tutor.steps.check'));
    expect(recap.text()).toContain(t('tutor.check.recapTopics', 1));
    expect(wrapper.findComponent(CourseReview).exists()).toBe(false);
    expect(wrapper.find('#target-3').findComponent(SustainabilityAdditions).exists()).toBe(true);

    await recap.find('[data-testid="recap-edit"]').trigger('click');
    expect(course.step).toBe(2);
    expect(wrapper.findComponent(CourseReview).exists()).toBe(true);

    course.setStep(3);
    wrapper.findComponent(TutorStepsBar).vm.$emit('select', 2);
    expect(course.step).toBe(2);
  });

  it('shows the progress in the review while one course of several is read again', () => {
    const course = useCourseStore();
    course.setFile(pdf);
    course.reading = READ;
    course.setStep(2);
    course.phase = 'sending';
    const wrapper = mount(ExistingCourseFlow);

    expect(wrapper.find('#target-2').findComponent(ReadingProgress).exists()).toBe(true);
    expect(wrapper.findComponent(CourseReview).exists()).toBe(false);
  });

  it('shows the updated syllabus on screen 4, the connections folded above it', async () => {
    const course = useCourseStore();
    course.setFile(pdf);
    course.reading = READ;
    course.setStep(4);
    const wrapper = mount(ExistingCourseFlow);

    expect(wrapper.find('#target-4').findComponent(UpdatedSyllabus).exists()).toBe(true);
    expect(wrapper.findComponent(SustainabilityAdditions).exists()).toBe(false);
    const recap = wrapper.find('[data-testid="additions-recap"]');
    expect(recap.find('.recap-label').text()).toBe(t('tutor.steps.additions'));
    expect(recap.text()).toContain(t('tutor.additions.selectedCount', 0));
    expect(recap.text()).toContain(t('tutor.additions.acceptedShort', 0));

    await recap.find('[data-testid="recap-edit"]').trigger('click');
    expect(course.step).toBe(3);
    expect(wrapper.findComponent(SustainabilityAdditions).exists()).toBe(true);
  });

  it('links the original file from the recap of step 1, kept on the device', async () => {
    const createObjectURL = vi.fn(() => 'blob:local');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const course = useCourseStore();
    course.setFile(pdf);
    course.reading = READ;
    course.setStep(2);
    const wrapper = mount(ExistingCourseFlow);

    const original = wrapper.find('[data-testid="course-recap"] [data-testid="original"]');
    expect(original.text()).toBe('tutor.check.openOriginal');
    expect(original.attributes('href')).toBe('blob:local');
    wrapper.unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local');
    vi.unstubAllGlobals();
  });

  it('brings the new step into view', async () => {
    const course = useCourseStore();
    course.setFile(pdf);
    course.reading = READ;
    course.setStep(2);
    mount(ExistingCourseFlow);
    vi.mocked(scrollToAnchor).mockClear();

    course.setStep(3);
    await flushPromises();
    expect(scrollToAnchor).toHaveBeenCalledWith('target-3');
  });

  it('asks before leaving the page with work that is not kept as a draft', () => {
    const course = useCourseStore();
    // the handler of this mount only: the other tests' wrappers still listen
    const addListener = vi.spyOn(window, 'addEventListener');
    const wrapper = mount(ExistingCourseFlow);
    const handler = addListener.mock.calls.find(([type]) => type === 'beforeunload')![1];
    addListener.mockRestore();
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      (handler as EventListener)(event);
      return event.defaultPrevented;
    };
    // nothing read yet: nothing to lose
    expect(leave()).toBe(false);

    course.setFile(pdf);
    course.reading = READ;
    course.setStep(2);
    expect(leave()).toBe(true);

    // kept as a draft: nothing lost
    useCourseDraftStore().isOn = true;
    expect(leave()).toBe(false);

    const removeListener = vi.spyOn(window, 'removeEventListener');
    wrapper.unmount();
    expect(removeListener).toHaveBeenCalledWith('beforeunload', handler);
    removeListener.mockRestore();
  });

  it('asks the self-evaluation under the updated syllabus, once it is downloaded', async () => {
    localStorage.setItem('featurePreview', JSON.stringify(['syllabusV2']));
    setActivePinia(createPinia());
    const course = useCourseStore();
    course.reading = READ;
    course.setStep(4);
    const wrapper = mount(ExistingCourseFlow);
    expect(wrapper.find('#target-4').findComponent(UpdatedSyllabus).exists()).toBe(true);
    expect(wrapper.findComponent(AutoEvaluationEnd).exists()).toBe(false);

    useSyllabusEvalStore().offerPost();
    await flushPromises();
    const form = wrapper.findComponent(AutoEvaluationEnd);
    expect(form.exists()).toBe(true);
    expect(scrollToAnchor).toHaveBeenCalledWith('syllabus-eval-end');

    form.vm.$emit('skip');
    await flushPromises();
    expect(wrapper.findComponent(AutoEvaluationEnd).exists()).toBe(false);
    expect(wrapper.find('#target-4').findComponent(UpdatedSyllabus).exists()).toBe(true);
    localStorage.clear();
  });
});
