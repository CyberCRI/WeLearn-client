import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import LearnModule from '../LearnModule.vue';
import LearnPage from '../LearnPage.vue';
import LearnModuleCard from '@/features/learn/components/LearnModuleCard.vue';
import TrailNavigation from '@/components/TrailNavigation.vue';
import ConfidenceCheck from '@/features/learn/components/ConfidenceCheck.vue';
import ConceptExplorer from '@/features/learn/components/steps/ConceptExplorer.vue';
import DimensionsDiagram from '@/features/learn/components/steps/DimensionsDiagram.vue';
import SortActivity from '@/features/learn/components/steps/SortActivity.vue';
import TimelineStep from '@/features/learn/components/steps/TimelineStep.vue';
import { getModuleContent } from '@/features/learn/modules';
import { getProgress, saveProgress } from '@/features/learn/progress';
import { track } from '@/utils/analytics';
import i18n from '@/localisation/i18n';

const routing = vi.hoisted(() => ({
  params: { id: 'foundations' } as Record<string, string>,
  push: vi.fn()
}));

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: routing.params }),
  useRouter: () => ({ push: routing.push })
}));
vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

const flags = vi.hoisted(() => ({ disabled: [] as string[] }));
vi.mock('@/stores/featureFlip', () => ({
  useFeatureFlipStore: () => ({
    isFeatureEnabled: (feature: string) => !flags.disabled.includes(feature)
  })
}));

const STEP_COMPONENTS = {
  concepts: ConceptExplorer,
  dimensions: DimensionsDiagram,
  sort: SortActivity,
  timeline: TimelineStep
} as const;

const RouterLink = { props: ['to'], template: '<a :href="to"><slot /></a>' };

describe('Learn pages', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
    routing.params = { id: 'foundations' };
    flags.disabled = [];
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('lists every module in order with its done status', () => {
    saveProgress('foundations', { completedAt: '2026-11-10' });
    const wrapper = mount(LearnPage, { global: { stubs: { RouterLink } } });

    const cards = wrapper.findAllComponents(LearnModuleCard);
    expect(cards.map((c) => c.props('to'))).toEqual([
      '/learn/foundations',
      '/learn/frameworks',
      '/learn/discipline'
    ]);
    expect(cards[0].props()).toMatchObject({
      title: getModuleContent('foundations', 'fr').title,
      isDone: true
    });
    expect(cards[1].props('isDone')).toBe(false);
    expect(cards[2].props()).toMatchObject({
      title: 'La durabilité dans votre discipline'
    });
  });

  it('lists and numbers only the modules that are on (prod: discipline alone, as 1)', () => {
    flags.disabled = ['learnFoundations', 'learnFrameworks'];
    const wrapper = mount(LearnPage, { global: { stubs: { RouterLink } } });

    const cards = wrapper.findAllComponents(LearnModuleCard);
    expect(cards.map((c) => [c.props('index'), c.props('to')])).toEqual([[1, '/learn/discipline']]);
  });

  it.each([
    [['learnFoundations', 'learnFrameworks'], 1],
    [[], 3]
  ])('gives the intro the number of modules shown (off: %j)', (disabled, count) => {
    flags.disabled = disabled;
    const $t = vi.fn((key: string) => key);
    mount(LearnPage, { global: { stubs: { RouterLink }, mocks: { $t } } });

    expect($t).toHaveBeenCalledWith('learn.intro', count);
  });

  it.each<['fr' | 'en', number, string]>([
    ['fr', 1, 'Un module court pour intégrer la durabilité dans votre enseignement.'],
    ['fr', 3, '3 modules courts pour intégrer la durabilité dans votre enseignement. Suivez-les'],
    ['en', 1, 'A short module to bring sustainability into your teaching.'],
    ['en', 3, '3 short modules to bring sustainability into your teaching. Follow them']
  ])('words the %s intro for %i module(s)', (locale, count, start) => {
    const text = i18n.global.t('learn.intro', count, { locale });

    expect(text.startsWith(start)).toBe(true);
    if (count === 1) expect(text).toBe(start);
  });

  it('numbers the modules shown 1, 2, 3 when they are all on', () => {
    const wrapper = mount(LearnPage, { global: { stubs: { RouterLink } } });

    expect(wrapper.findAllComponents(LearnModuleCard).map((c) => c.props('index'))).toEqual([
      1, 2, 3
    ]);
  });

  it('skips a module that is off in the next-module link', async () => {
    flags.disabled = ['learnFrameworks'];
    const wrapper = mount(LearnModule);

    const next = wrapper.vm as unknown as { next: { to: string } | null };
    expect(next.next?.to).toBe('/learn/discipline');
  });

  it('shows a not-found message for an unknown module', () => {
    routing.params = { id: 'discipline' };
    const wrapper = mount(LearnModule);

    expect(wrapper.text()).toContain('learn.module.notFound');
  });

  it('skips a step, keeps it unchecked, and reopens it from the steps bar', async () => {
    const wrapper = mount(LearnModule);
    const nav = () => wrapper.findComponent(TrailNavigation);
    const bar = () => wrapper.findComponent({ name: 'ProgressBar' });

    nav().vm.$emit('next'); // intro → step 1
    await flushPromises();
    nav().vm.$emit('next'); // skip step 1
    await flushPromises();

    // the current step is listed too, the bar only marks the ones behind or ahead of it
    expect(bar().props('skipped')).toEqual([1, 2]);
    bar().vm.$emit('select', 1);
    await flushPromises();
    expect(bar().props('currentStep')).toBe(1);
    expect(bar().props('reached')).toBe(2);
  });

  it('runs a module from intro to wrap-up and saves progress', async () => {
    const wrapper = mount(LearnModule);
    const steps = getModuleContent('foundations', 'fr').steps;

    wrapper.findComponent(ConfidenceCheck).vm.$emit('update:modelValue', 2);
    wrapper.findComponent(TrailNavigation).vm.$emit('next');
    await flushPromises();

    expect(track).toHaveBeenCalledWith('Learn Module Started', { module: 'foundations' });
    expect(track).toHaveBeenCalledWith('Learn Confidence Rated', {
      module: 'foundations',
      moment: 'before',
      value: 2
    });
    expect(getProgress('foundations').confidenceBefore).toBe(2);

    for (const step of steps) {
      const nav = wrapper.findComponent(TrailNavigation);
      expect(nav.props('hint')).toBe('learn.module.nextHint');
      wrapper
        .findComponent(STEP_COMPONENTS[step.type as keyof typeof STEP_COMPONENTS])
        .vm.$emit('done');
      await flushPromises();
      expect(nav.props('hint')).toBeUndefined();
      nav.vm.$emit('next');
      await flushPromises();
    }

    expect(wrapper.text()).toContain('learn.module.takeawaysTitle');
    expect(getProgress('foundations').completedAt).toBeTruthy();
    expect(track).toHaveBeenCalledWith('Learn Module Completed', { module: 'foundations' });

    wrapper.findComponent(ConfidenceCheck).vm.$emit('update:modelValue', 4);
    await flushPromises();
    expect(getProgress('foundations').confidenceAfter).toBe(4);

    // wrap-up: back to the list (left), next module (right)
    const buttons = wrapper.findAll('button');
    await buttons[buttons.length - 2].trigger('click');
    await buttons[buttons.length - 1].trigger('click');
    expect(routing.push.mock.calls).toEqual([['/learn'], ['/learn/frameworks']]);
  });
});
