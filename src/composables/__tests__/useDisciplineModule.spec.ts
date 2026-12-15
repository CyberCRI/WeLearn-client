import { nextTick, reactive } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDisciplineModule } from '../useDisciplineModule';
import { basePostAxios } from '@/api/requests';
import { flushPromises } from '@vue/test-utils';
import { ScreensEnum } from '@/types/learn/discipline';
import { track } from '@/utils/analytics';

// one route per test, so a test can change the query like a browser back/forward would
const routing = vi.hoisted(() => ({
  route: { query: {} } as { query: Record<string, string> },
  push: null as unknown as ReturnType<typeof vi.fn>
}));

vi.mock('vue-router', () => ({
  useRoute: () => routing.route,
  useRouter: () => ({ push: routing.push, replace: vi.fn() })
}));

vi.mock('@/api/requests', () => ({
  basePostAxios: vi.fn()
}));

vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

describe('useDisciplineModule form answers', () => {
  beforeEach(() => {
    localStorage.clear();
    routing.route = reactive({ query: {} });
    routing.push = vi.fn();
    vi.mocked(basePostAxios).mockResolvedValue({} as Awaited<ReturnType<typeof basePostAxios>>);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('registerFormAnswer', () => {
    it('posts one entry per answer as a string', async () => {
      const { registerFormAnswer } = useDisciplineModule();

      await registerFormAnswer({ link: 3, willUse: 'yes' }, 'math_microlearning_pre');

      expect(basePostAxios).toHaveBeenCalledTimes(2);
      expect(basePostAxios).toHaveBeenCalledWith('/metric/form_data', {
        form_name: 'math_microlearning_pre',
        question: 'link',
        answer: '3',
        answer_type: 'text'
      });
      expect(basePostAxios).toHaveBeenCalledWith('/metric/form_data', {
        form_name: 'math_microlearning_pre',
        question: 'willUse',
        answer: 'yes',
        answer_type: 'text'
      });
    });

    it('sends empty answers as empty strings', async () => {
      const { registerFormAnswer } = useDisciplineModule();

      await registerFormAnswer(
        { link: 3, willUse: '', feedback: undefined },
        'math_microlearning_pre'
      );

      expect(basePostAxios).toHaveBeenCalledTimes(3);
      expect(basePostAxios).toHaveBeenCalledWith(
        '/metric/form_data',
        expect.objectContaining({ question: 'willUse', answer: '' })
      );
      expect(basePostAxios).toHaveBeenCalledWith(
        '/metric/form_data',
        expect.objectContaining({ question: 'feedback', answer: '' })
      );
    });

    it('records the form as answered in localStorage on success', async () => {
      const { registerFormAnswer } = useDisciplineModule();

      await registerFormAnswer({ link: 3 }, 'math_microlearning_pre');

      expect(localStorage.getItem('evalForm:math_microlearning_pre')).toBe('true');
    });

    it('does not record the form locally when the request fails', async () => {
      vi.mocked(basePostAxios).mockRejectedValue(new Error('network'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { registerFormAnswer } = useDisciplineModule();

      const result = await registerFormAnswer({ link: 3 }, 'math_microlearning_pre');

      expect(result).toBeUndefined();
      expect(localStorage.getItem('evalForm:math_microlearning_pre')).toBeNull();
    });
  });

  describe('startTrail', () => {
    it('submits pre answers under the discipline-prefixed form name', async () => {
      const { selectDiscipline, preAnswers, startTrail } = useDisciplineModule();
      selectDiscipline('math');
      preAnswers.confidence = 4;

      startTrail();
      await flushPromises();

      expect(basePostAxios).toHaveBeenCalledWith(
        '/metric/form_data',
        expect.objectContaining({ form_name: 'math_microlearning_pre', question: 'confidence' })
      );
      expect(localStorage.getItem('evalForm:math_microlearning_pre')).toBe('true');
    });

    it('does not submit anything when no pre answer was given', async () => {
      const { selectDiscipline, preAnswers, startTrail } = useDisciplineModule();
      selectDiscipline('math');
      preAnswers.willUse = '';

      startTrail();
      await flushPromises();

      expect(basePostAxios).not.toHaveBeenCalled();
      expect(localStorage.getItem('evalForm:math_microlearning_pre')).toBeNull();
    });
  });

  describe('goToComplete', () => {
    it('submits post answers under the post form name', async () => {
      const { selectDiscipline, preAnswers, postAnswers, goToComplete } = useDisciplineModule();
      selectDiscipline('math');
      preAnswers.confidence = 1;
      postAnswers.confidence = 5;

      goToComplete();
      await flushPromises();

      expect(basePostAxios).toHaveBeenCalledTimes(1);
      expect(basePostAxios).toHaveBeenCalledWith('/metric/form_data', {
        form_name: 'math_microlearning_post',
        question: 'confidence',
        answer: '5',
        answer_type: 'text'
      });
      expect(localStorage.getItem('evalForm:math_microlearning_post')).toBe('true');
    });

    it('does not submit anything when no post answer was given', async () => {
      const { selectDiscipline, goToComplete } = useDisciplineModule();
      selectDiscipline('math');

      goToComplete();
      await flushPromises();

      expect(basePostAxios).not.toHaveBeenCalled();
    });
  });

  describe('single submission (WL-010)', () => {
    const postsFor = (question: string) =>
      vi
        .mocked(basePostAxios)
        .mock.calls.filter(([, body]) => (body as { question: string }).question === question);

    it('hides the pre form as soon as it is submitted', async () => {
      const { selectDiscipline, preAnswers, startTrail, shouldHideAutoEvalStart } =
        useDisciplineModule();
      selectDiscipline('math');
      expect(shouldHideAutoEvalStart.value).toBe(false);
      preAnswers.link = 2;

      startTrail();
      await flushPromises();

      expect(shouldHideAutoEvalStart.value).toBe(true);
    });

    it('posts the pre answers once after submit, Back, then Next', async () => {
      const { selectDiscipline, preAnswers, startTrail, prevStep, goToautoEvalStart, screen } =
        useDisciplineModule();
      selectDiscipline('math');
      preAnswers.link = 2;
      preAnswers.confidence = 4;

      startTrail();
      await flushPromises();
      prevStep();
      expect(screen.value).toBe(ScreensEnum.briefing);
      goToautoEvalStart();
      await flushPromises();

      expect(screen.value).toBe(ScreensEnum.trail);
      expect(basePostAxios).toHaveBeenCalledTimes(2);
    });

    it('posts the pre answers once when the form is reached again with browser Back', async () => {
      const { selectDiscipline, preAnswers, startTrail, screen } = useDisciplineModule();
      selectDiscipline('math');
      preAnswers.link = 2;

      startTrail();
      await flushPromises();
      screen.value = ScreensEnum.autoEvalStart;
      startTrail();
      await flushPromises();

      expect(basePostAxios).toHaveBeenCalledTimes(1);
    });

    it('posts the post answers once after browser Back from Complete, then Finish', async () => {
      const { selectDiscipline, postAnswers, goToComplete, screen } = useDisciplineModule();
      selectDiscipline('math');
      postAnswers.link = 5;
      postAnswers.willUse = 'yes';

      goToComplete();
      await flushPromises();
      screen.value = ScreensEnum.autoEvalEnd;
      goToComplete();
      await flushPromises();

      expect(basePostAxios).toHaveBeenCalledTimes(2);
      expect(localStorage.getItem('evalForm:math_microlearning_post')).toBe('true');
    });

    it('does not post an answer twice while its request is still running', async () => {
      const { selectDiscipline, preAnswers, startTrail } = useDisciplineModule();
      selectDiscipline('math');
      preAnswers.link = 2;

      startTrail();
      startTrail();
      await flushPromises();

      expect(basePostAxios).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('evalForm:math_microlearning_pre')).toBe('true');
    });

    it('discards the pre answers on skip and posts nothing', async () => {
      const { selectDiscipline, preAnswers, skipAutoEvalStart, screen, shouldHideAutoEvalStart } =
        useDisciplineModule();
      selectDiscipline('math');
      preAnswers.link = 2;

      skipAutoEvalStart();
      await flushPromises();

      expect(screen.value).toBe(ScreensEnum.trail);
      expect(preAnswers).toEqual({});
      expect(basePostAxios).not.toHaveBeenCalled();
      expect(shouldHideAutoEvalStart.value).toBe(false);
    });

    it('discards the post answers on skip and posts nothing', async () => {
      const { selectDiscipline, postAnswers, skipAutoEvalEnd, screen } = useDisciplineModule();
      selectDiscipline('math');
      postAnswers.feedback = 'half written';

      skipAutoEvalEnd();
      await flushPromises();

      expect(screen.value).toBe(ScreensEnum.complete);
      expect(postAnswers).toEqual({});
      expect(basePostAxios).not.toHaveBeenCalled();
      expect(localStorage.getItem('evalForm:math_microlearning_post')).toBeNull();
    });

    it('only re-sends the failed answers on retry after a partial failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.mocked(basePostAxios).mockImplementation(async (_url, body) => {
        if ((body as { question: string }).question === 'link') throw new Error('network');
        return {} as Awaited<ReturnType<typeof basePostAxios>>;
      });
      const { selectDiscipline, preAnswers, startTrail, shouldHideAutoEvalStart } =
        useDisciplineModule();
      selectDiscipline('math');
      preAnswers.link = 2;
      preAnswers.confidence = 4;

      startTrail();
      await flushPromises();

      expect(console.error).toHaveBeenCalled();
      expect(shouldHideAutoEvalStart.value).toBe(false);
      expect(JSON.parse(localStorage.getItem('evalForm:math_microlearning_pre')!)).toEqual([
        'confidence'
      ]);

      vi.mocked(basePostAxios).mockResolvedValue({} as Awaited<ReturnType<typeof basePostAxios>>);
      startTrail();
      await flushPromises();

      expect(postsFor('confidence')).toHaveLength(1);
      expect(postsFor('link')).toHaveLength(2);
      expect(shouldHideAutoEvalStart.value).toBe(true);
      expect(localStorage.getItem('evalForm:math_microlearning_pre')).toBe('true');
    });

    it('skips the answers a previous visit already saved', async () => {
      localStorage.setItem('evalForm:math_microlearning_pre', JSON.stringify(['confidence']));
      const { registerFormAnswer } = useDisciplineModule();

      const result = await registerFormAnswer({ link: 2, confidence: 4 }, 'math_microlearning_pre');

      expect(result).toEqual({ link: 2, confidence: 4 });
      expect(basePostAxios).toHaveBeenCalledTimes(1);
      expect(postsFor('link')).toHaveLength(1);
    });

    it('never posts a form already submitted on a previous visit', async () => {
      localStorage.setItem('evalForm:math_microlearning_pre', 'true');
      const { registerFormAnswer } = useDisciplineModule();

      await registerFormAnswer({ link: 2 }, 'math_microlearning_pre');

      expect(basePostAxios).not.toHaveBeenCalled();
    });
  });

  describe('analytics', () => {
    it('tracks the start, each step and the end of a trail', () => {
      const { selectDiscipline, startTrail, nextStep, postAnswers, goToComplete } =
        useDisciplineModule();
      selectDiscipline('math');

      startTrail();
      nextStep();
      postAnswers.confidence = 5;
      goToComplete();

      expect(track).toHaveBeenCalledWith('Microlearning Started', { discipline: 'math' });
      expect(track).toHaveBeenCalledWith('Microlearning Step Completed', {
        discipline: 'math',
        stepIndex: 0
      });
      expect(track).toHaveBeenCalledWith('Microlearning Completed', {
        discipline: 'math',
        hasPreEval: false,
        hasPostEval: true
      });
    });
  });

  describe('goToautoEvalStart', () => {
    it('shows the pre form when it was never submitted', () => {
      const { selectDiscipline, goToautoEvalStart, screen } = useDisciplineModule();
      selectDiscipline('math');

      goToautoEvalStart();

      expect(screen.value).toBe(ScreensEnum.autoEvalStart);
    });

    it('goes straight to the trail when the pre form was already submitted', () => {
      localStorage.setItem('evalForm:math_microlearning_pre', 'true');
      const { selectDiscipline, goToautoEvalStart, screen, step } = useDisciplineModule();
      selectDiscipline('math');

      goToautoEvalStart();

      expect(screen.value).toBe(ScreensEnum.trail);
      expect(step.value).toBe(0);
      expect(basePostAxios).not.toHaveBeenCalled();
    });
  });

  describe('nextStep on the last step', () => {
    it('shows the post form when it was never submitted', () => {
      const { selectDiscipline, nextStep, screen, step, currentData } = useDisciplineModule();
      selectDiscipline('math');
      step.value = currentData.value!.steps.length - 1;

      nextStep();

      expect(screen.value).toBe(ScreensEnum.autoEvalEnd);
    });

    it('goes straight to the end when the post form was already submitted', () => {
      localStorage.setItem('evalForm:math_microlearning_post', 'true');
      const { selectDiscipline, nextStep, screen, step, currentData } = useDisciplineModule();
      selectDiscipline('math');
      step.value = currentData.value!.steps.length - 1;

      nextStep();

      expect(screen.value).toBe(ScreensEnum.complete);
      expect(basePostAxios).not.toHaveBeenCalled();
    });
  });

  describe('prevStep', () => {
    it('goes back to the briefing from the first step when the pre form is hidden', () => {
      localStorage.setItem('evalForm:math_microlearning_pre', 'true');
      const { selectDiscipline, goToautoEvalStart, prevStep, screen } = useDisciplineModule();
      selectDiscipline('math');
      goToautoEvalStart();

      prevStep();

      expect(screen.value).toBe(ScreensEnum.briefing);
    });
  });

  describe('shouldHideAutoEvalStart', () => {
    it('is false when the pre form was never submitted for the discipline', () => {
      const { selectDiscipline, shouldHideAutoEvalStart } = useDisciplineModule();
      selectDiscipline('math');

      expect(shouldHideAutoEvalStart.value).toBe(false);
    });

    it('is true when the pre form was submitted for the discipline', () => {
      localStorage.setItem('evalForm:math_microlearning_pre', 'true');
      const { selectDiscipline, shouldHideAutoEvalStart } = useDisciplineModule();
      selectDiscipline('math');

      expect(shouldHideAutoEvalStart.value).toBe(true);
    });

    it('is scoped to the selected discipline', () => {
      localStorage.setItem('evalForm:history_microlearning_pre', 'true');
      const { selectDiscipline, shouldHideAutoEvalStart } = useDisciplineModule();
      selectDiscipline('math');

      expect(shouldHideAutoEvalStart.value).toBe(false);
    });
  });

  describe('navigation', () => {
    it('goes back to the trail', () => {
      const { selectDiscipline, backToTrail, screen } = useDisciplineModule();
      selectDiscipline('math');

      backToTrail();

      expect(screen.value).toBe(ScreensEnum.trail);
    });

    it('restarts from the welcome screen and forgets the progress', () => {
      const { selectDiscipline, startTrail, nextStep, flipCard, restart, ...state } =
        useDisciplineModule();
      selectDiscipline('math');
      state.preAnswers.confidence = 2;
      startTrail();
      nextStep();
      flipCard(0);

      restart();

      expect(state.screen.value).toBe(ScreensEnum.welcome);
      expect(state.disc.value).toBeNull();
      expect(state.current_disc.value).toBeNull();
      expect(state.step.value).toBe(0);
      expect(state.flippedCards.value).toEqual([]);
      expect(state.preAnswers).toEqual({});
      expect(state.preLocked.value).toBe(false);
    });

    it('pushes the screen and step to the url', async () => {
      routing.route.query = { lang: 'en' };
      const { selectDiscipline, startTrail } = useDisciplineModule();
      selectDiscipline('math');
      startTrail();
      await nextTick();

      expect(routing.push).toHaveBeenLastCalledWith({
        query: { lang: 'en', disc: 'math', screen: ScreensEnum.trail, step: '0' }
      });
    });
  });

  describe('flipCard', () => {
    it('reveals each card once and never hides it again', () => {
      const { flipCard, flippedCards } = useDisciplineModule();

      flipCard(1);
      flipCard(0);
      flipCard(1);

      expect(flippedCards.value).toEqual([1, 0]);
    });
  });

  describe('chooseActivity', () => {
    it('stores the chosen activity and can clear it', () => {
      const { selectDiscipline, chooseActivity, actChoice, chosenActivity } = useDisciplineModule();
      selectDiscipline('math');

      chooseActivity({ apport: 0, act: 0 });

      expect(actChoice.value).toEqual({ apport: 0, act: 0 });
      expect(chosenActivity.value).not.toBeNull();

      chooseActivity(null);

      expect(actChoice.value).toBeNull();
      expect(chosenActivity.value).toBeNull();
    });
  });

  describe('url query (applyQuery)', () => {
    it('restores the discipline, screen and step from the url', async () => {
      const { disc, screen, step } = useDisciplineModule();

      routing.route.query = { disc: 'math', screen: ScreensEnum.trail, step: '2' };
      await nextTick();

      expect(disc.value).toBe('math');
      expect(screen.value).toBe(ScreensEnum.trail);
      expect(step.value).toBe(2);
    });

    it('clamps the step to the trail length', async () => {
      const { step, currentData } = useDisciplineModule();

      routing.route.query = { disc: 'math', screen: ScreensEnum.trail, step: '999' };
      await nextTick();

      expect(step.value).toBe(currentData.value!.steps.length - 1);
    });

    it('starts at the first step when the step is not a number', async () => {
      const { step, screen } = useDisciplineModule();

      routing.route.query = { disc: 'math', screen: ScreensEnum.briefing, step: 'abc' };
      await nextTick();

      expect(screen.value).toBe(ScreensEnum.briefing);
      expect(step.value).toBe(0);
    });

    it.each([
      ['an unknown discipline', { disc: 'astrology', screen: 'trail' }],
      ['an unknown screen', { disc: 'math', screen: 'nowhere' }],
      ['no screen', { disc: 'math' }]
    ])('goes back to the welcome screen for %s', async (_, query) => {
      const { selectDiscipline, screen } = useDisciplineModule();
      selectDiscipline('math');
      await nextTick();

      routing.route.query = query;
      await nextTick();

      expect(screen.value).toBe(ScreensEnum.welcome);
    });
  });
});
