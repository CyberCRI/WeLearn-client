import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import ScratchWizard from '@/features/syllabus/components/ScratchWizard.vue';
import { createPinia, setActivePinia } from 'pinia';
import TutorStepsBar from '@/features/syllabus/components/TutorStepsBar.vue';
import CursusInfo from '@/features/syllabus/components/CursusInfo.vue';
import ToasterComponent from '@/components/ToasterComponent.vue';
import { useTutorStore } from '@/features/syllabus/stores/tutor';
import { scrollToAnchor } from '@/utils/navigation';
import AutoEvaluationEnd from '@/components/learn/discipline/AutoEvaluationEnd.vue';
import EditableSyllabus from '@/features/syllabus/components/ThirdStep.vue';
import { useSyllabusEvalStore } from '@/features/syllabus/stores/syllabusEval';
import AiNotice from '@/components/AiNotice.vue';
import PathNotices from '@/features/syllabus/components/PathNotices.vue';
import StepRecap from '@/features/syllabus/components/StepRecap.vue';

// the wizard scrolls to the current step on mount, but the wrapper isn't in the document
vi.mock('@/utils/navigation', () => ({ scrollToAnchor: vi.fn() }));

describe('ScratchWizard', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.mocked(scrollToAnchor).mockClear();
  });
  it('shows its four steps in the steps bar', () => {
    const store = useTutorStore();
    store.step = 3;
    const wrapper = mount(ScratchWizard, { shallow: true });
    const bar = wrapper.findComponent(TutorStepsBar);
    expect(bar.props('labels')).toHaveLength(4);
    expect(bar.props('step')).toBe(3);
  });

  it('says the syllabus is written by an AI', () => {
    const wrapper = mount(ScratchWizard, { shallow: true });
    // the same notices as the "I have a course" path
    expect(wrapper.findComponent(PathNotices).exists()).toBe(true);
    const notices = mount(PathNotices, { shallow: true });
    expect(notices.findComponent(AiNotice).props('feature')).toBe('syllabus');
  });

  it('puts what it is given before the steps', () => {
    const wrapper = mount(ScratchWizard, {
      shallow: true,
      slots: { intro: '<p data-testid="intro">intro</p>' }
    });
    expect(wrapper.find('[data-testid="intro"]').exists()).toBe(true);
  });

  it('scrolls to the new step when the step changes', async () => {
    const store = useTutorStore();
    mount(ScratchWizard, { shallow: true });
    expect(scrollToAnchor).toHaveBeenLastCalledWith('target-1');
    store.step = 2;
    await flushPromises();
    expect(scrollToAnchor).toHaveBeenLastCalledWith('target-2');
  });

  it('folds finished steps into a recap that can be opened again', async () => {
    const store = useTutorStore();
    store.step = 2;
    const wrapper = mount(ScratchWizard, { shallow: true });
    expect(wrapper.findComponent(CursusInfo).exists()).toBe(false);
    // the recap shared with the other path
    const recap = wrapper.find('#target-1').findComponent(StepRecap);
    expect(recap.props('label')).toBe(
      wrapper.findComponent(TutorStepsBar).props('labels')[0] as string
    );
    expect(recap.props('isOpen')).toBeFalsy();

    recap.vm.$emit('edit');
    await flushPromises();
    expect(wrapper.findComponent(CursusInfo).exists()).toBe(true);
    expect(recap.props('isOpen')).toBe(true);

    recap.vm.$emit('edit');
    await flushPromises();
    expect(wrapper.findComponent(CursusInfo).exists()).toBe(false);
  });

  it('folds the documents step back and returns to the current step when the files did not change', async () => {
    const store = useTutorStore();
    store.step = 4;
    const handleSummaryFiles = vi.spyOn(store, 'handleSummaryFiles').mockResolvedValue(true);
    const wrapper = mount(ScratchWizard, { shallow: true });
    wrapper.find('#target-1').findComponent(StepRecap).vm.$emit('edit');
    await flushPromises();

    await (wrapper.findComponent(CursusInfo).props('action') as () => Promise<void>)();
    await flushPromises();

    expect(handleSummaryFiles).toHaveBeenCalledOnce();
    expect(store.step).toBe(4);
    expect(wrapper.findComponent(CursusInfo).exists()).toBe(false);
    expect(scrollToAnchor).toHaveBeenLastCalledWith('target-4');
  });

  it('keeps the documents step open when the files were not kept as they are', async () => {
    const store = useTutorStore();
    store.step = 4;
    vi.spyOn(store, 'handleSummaryFiles').mockResolvedValue(false);
    const wrapper = mount(ScratchWizard, { shallow: true });
    wrapper.find('#target-1').findComponent(StepRecap).vm.$emit('edit');
    await flushPromises();
    vi.mocked(scrollToAnchor).mockClear();

    await (wrapper.findComponent(CursusInfo).props('action') as () => Promise<void>)();
    await flushPromises();

    expect(wrapper.findComponent(CursusInfo).exists()).toBe(true);
    expect(scrollToAnchor).not.toHaveBeenCalled();
  });

  it('shows an error when the word file could not be downloaded', async () => {
    const store = useTutorStore();
    const wrapper = mount(ScratchWizard, { shallow: true });
    expect(wrapper.findComponent(ToasterComponent).exists()).toBe(false);

    store.hasDownloadError = true;
    await flushPromises();

    const toaster = wrapper.findComponent(ToasterComponent);
    expect(toaster.props()).toMatchObject({
      level: 'error',
      title: 'tutor.downloadError.title',
      description: 'tutor.downloadError.description'
    });
    expect(toaster.attributes('role')).toBe('alert');
  });

  it('writes the course details typed in the first step to the store', async () => {
    const store = useTutorStore();
    const wrapper = mount(ScratchWizard, { shallow: true });
    const info = wrapper.findComponent(CursusInfo);
    info.vm.$emit('update:courseTitle', 'Ecology');
    info.vm.$emit('update:level', 'Master');
    info.vm.$emit('update:duration', '10h');
    info.vm.$emit('update:description', 'About soils');
    expect(store.courseTitle).toBe('Ecology');
    expect(store.level).toBe('Master');
    expect(store.duration).toBe('10h');
    expect(store.description).toBe('About soils');
  });

  describe('the self-evaluation on the syllabus step', () => {
    afterEach(() => localStorage.clear());

    it('asks it under the syllabus the first time with syllabus v2, once it is downloaded', async () => {
      localStorage.setItem('featurePreview', JSON.stringify(['syllabusV2']));
      setActivePinia(createPinia());
      useTutorStore().step = 4;
      const wrapper = mount(ScratchWizard, { shallow: true });
      expect(wrapper.findComponent(EditableSyllabus).exists()).toBe(true);
      expect(wrapper.findComponent(AutoEvaluationEnd).exists()).toBe(false);

      useSyllabusEvalStore().offerPost();
      await flushPromises();
      const form = wrapper.findComponent(AutoEvaluationEnd);
      expect(form.props('willUseQuestion')).toBe('autoEvaluation.syllabus.willUse');
      expect(scrollToAnchor).toHaveBeenLastCalledWith('syllabus-eval-end');

      form.vm.$emit('skip');
      await flushPromises();
      expect(wrapper.findComponent(AutoEvaluationEnd).exists()).toBe(false);
      expect(wrapper.findComponent(EditableSyllabus).exists()).toBe(true);
    });

    it('is not there without syllabus v2: the current creator as it was', () => {
      useTutorStore().step = 4;
      useSyllabusEvalStore().offerPost();
      const wrapper = mount(ScratchWizard, { shallow: true });

      expect(wrapper.findComponent(AutoEvaluationEnd).exists()).toBe(false);
      expect(wrapper.findComponent(EditableSyllabus).exists()).toBe(true);
    });
  });
});
