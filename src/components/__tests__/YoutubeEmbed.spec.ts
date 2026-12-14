import { describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import YoutubeEmbed from '@/components/YoutubeEmbed.vue';
import { track } from '@/utils/analytics';

vi.mock('@/utils/analytics', () => ({ track: vi.fn() }));

const mountEmbed = (poster?: string) =>
  mount(YoutubeEmbed, { props: { videoId: 'abc123', title: 'Tutorial', poster } });

describe('YoutubeEmbed', () => {
  it('loads nothing from youtube before the click', () => {
    const wrapper = mountEmbed('/poster.jpg');

    expect(wrapper.find('iframe').exists()).toBe(false);
    expect(wrapper.get('img').attributes('src')).toBe('/poster.jpg');
    expect(wrapper.get('button').attributes('aria-label')).toBe('video.play: Tutorial');
    expect(wrapper.text()).toContain('video.notice');
  });

  it('has no image without a poster', () => {
    expect(mountEmbed().find('img').exists()).toBe(false);
  });

  it('loads the nocookie player on click and tracks it', async () => {
    const wrapper = mountEmbed();

    await wrapper.get('button').trigger('click');

    const iframe = wrapper.get('iframe');
    expect(iframe.attributes('src')).toBe(
      'https://www.youtube-nocookie.com/embed/abc123?autoplay=1&rel=0'
    );
    expect(iframe.attributes('title')).toBe('Tutorial');
    expect(iframe.attributes('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(wrapper.find('button').exists()).toBe(false);
    expect(track).toHaveBeenCalledWith('Video Played', { videoId: 'abc123' });
  });
});
