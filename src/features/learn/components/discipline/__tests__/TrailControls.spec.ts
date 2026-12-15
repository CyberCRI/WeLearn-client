import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import WelcomeScreen from '../WelcomeScreen.vue';
import TrailHeader from '../TrailHeader.vue';
import TrailScreen from '../TrailScreen.vue';
import { DATA } from '@/features/learn/modules/discipline';

const disciplines = [
  { id: 'math', name: 'Maths' },
  { id: 'physics', name: 'Physics' }
];

describe('WelcomeScreen', () => {
  it('starts only once a discipline is chosen, with that discipline', async () => {
    const wrapper = mount(WelcomeScreen, { props: { disciplines } });
    const start = wrapper.get('.btn-primary');

    expect(start.attributes('disabled')).toBeDefined();

    const cards = wrapper.findAll('.discipline-card');
    await cards[1].trigger('click');

    expect(cards[1].classes()).toContain('selected');
    expect(start.attributes('disabled')).toBeUndefined();

    await start.trigger('click');
    expect(wrapper.emitted('select')).toEqual([['physics']]);
  });
});

describe('TrailHeader', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const mountHeader = () =>
    mount(TrailHeader, {
      props: { discipline: disciplines[0], currentStep: 1, totalSteps: 4 }
    });

  it('restarts only when the user confirms', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    const wrapper = mountHeader();

    await wrapper.get('.back-link').trigger('click');
    expect(wrapper.emitted('restart')).toBeUndefined();

    confirm.mockReturnValueOnce(true);
    await wrapper.get('.back-link').trigger('click');
    expect(wrapper.emitted('restart')).toHaveLength(1);
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});

describe('TrailScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const discipline = DATA.fr.math;

  // the step after the flip cards needs no action before moving on
  const mountScreen = (step: number) =>
    mount(TrailScreen, {
      props: {
        disciplineMeta: disciplines[0],
        discipline,
        step,
        reached: step,
        flipDone: false,
        flippedCards: [],
        chosenActivity: null,
        reflectionAnswers: [],
        progress: 0
      },
      global: { stubs: { TrailNavigation: false } }
    });

  it('passes previous and restart up from the navigation and the header', async () => {
    const wrapper = mountScreen(1);

    wrapper.findComponent(TrailHeader).vm.$emit('restart');
    wrapper.findComponent({ name: 'TrailNavigation' }).vm.$emit('back');
    await wrapper.vm.$nextTick();

    expect(wrapper.emitted('restart')).toHaveLength(1);
    expect(wrapper.emitted('previous')).toHaveLength(1);
  });

  it('lets an unfinished step be skipped, with a hint until it is done', async () => {
    const wrapper = mountScreen(0);
    const nav = () => wrapper.findComponent({ name: 'TrailNavigation' });

    expect(nav().props('hint')).toBe('learn.module.nextHint');
    nav().vm.$emit('next');
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('next')).toHaveLength(1);

    await wrapper.setProps({ flipDone: true });
    expect(nav().props('hint')).toBeUndefined();
  });

  it('marks skipped steps in the steps bar and reopens any reached step', async () => {
    const wrapper = mountScreen(1);
    const bar = wrapper.findComponent({ name: 'ProgressBar' });

    // the flip step (0) was left unfinished
    expect(bar.props('skipped')).toEqual([0]);
    bar.vm.$emit('select', 0);
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('select')).toEqual([[0]]);
  });
});
