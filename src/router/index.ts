import { createRouter, createWebHistory, type RouteLocationNormalized } from 'vue-router';
import SearchSDG from '@/views/SearchSDG.vue';
import QandA from '@/views/QandA.vue';
import Bookmarks from '@/views/BookmarkdSources.vue';
import Tutor from '@/views/TutorPage.vue';
import NotFound from '@/views/NotFound.vue';
import DisciplineModule from '@/views/DisciplineModule.vue';
import TestMAS from '@/views/TestMAS.vue';
import { useAuthStore } from '@/stores/auth';
import { useFeatureFlipStore, type Feature } from '@/stores/featureFlip';
import RegisterPage from '@/views/RegisterPage.vue';
import { isLearnModule, isModuleVisible } from '@/learn/moduleList';
import type { SignupPromptReason } from '@/types';

declare module 'vue-router' {
  interface RouteMeta {
    // where auth is on, a guest can't open the page. pages not marked are open to guests
    requiresAuth?: boolean;
    // a guest gets the signup prompt for this reason instead of the keycloak login
    signupPromptReason?: SignupPromptReason;
    // the page is reachable only where this feature is on (stores/featureFlip.ts)
    feature?: Feature;
    // no welcome form here: it waits for the next normal page (onboarding flags stay unchanged)
    hideWelcome?: boolean;
    // no header nor nav bar (App.vue): pages reached from the keycloak login
    hideTemplate?: boolean;
    // a hidden page is never where a disabled page sends the user
    isHidden?: boolean;
  }
}

// a module that is off sends back to the hub (meta.feature would fall back to the chat).
// unknown ids pass: the page shows its "module not found" box
function learnModuleGuard(id: unknown) {
  if (!isLearnModule(id)) return true;
  return isModuleVisible(id, useFeatureFlipStore().isFeatureEnabled) || '/learn';
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/q-and-a'
    },
    {
      path: '/register',
      name: 'register',
      component: RegisterPage,
      meta: { requiresAuth: false, hideWelcome: true, hideTemplate: true }
    },
    // the "Other" entry of the keycloak login's list of universities
    {
      path: '/request-university',
      name: 'requestUniversity',
      component: () => import('@/views/UniversityRequestPage.vue'),
      meta: { requiresAuth: false, hideWelcome: true, hideTemplate: true }
    },
    // keycloak sends users here once their account is set up (password set from the sign-up
    // email): straight to the keycloak login, then back to the home page
    {
      path: '/login',
      name: 'login',
      component: { render: () => null },
      meta: { hideWelcome: true },
      beforeEnter: () => {
        const authStore = useAuthStore();
        // the auth guard above has waited for keycloak init
        if (!authStore.shouldAuthenticate || authStore.isAuthenticated) return '/';
        authStore.login(window.location.origin + '/');
        return false;
      }
    },
    // the chat comes first: the first enabled feature route is where a disabled one redirects
    {
      path: '/q-and-a',
      name: 'q-and-a',
      component: QandA,
      meta: { feature: 'chat' }
    },
    {
      path: '/search',
      name: 'search-sdg',
      component: SearchSDG,
      meta: { feature: 'search' }
    },
    {
      path: '/bookmarks',
      name: 'bookmarks',
      component: Bookmarks,
      meta: { requiresAuth: true, signupPromptReason: 'bookmarks', feature: 'bookmarks' }
    },
    {
      path: '/tutor',
      name: 'tutor',
      component: Tutor,
      meta: { feature: 'tutor' }
    },
    {
      path: '/tutor_test',
      name: 'tutor_test',
      component: TestMAS,
      meta: { requiresAuth: true }
    },
    {
      path: '/terms',
      name: 'terms',
      component: () => import('@/views/TermsPage.vue')
    },
    // learn: a hub of short modules. nested so the nav entry stays active inside a module
    {
      path: '/learn',
      meta: { feature: 'learn' },
      children: [
        { path: '', name: 'learn', component: () => import('@/views/LearnPage.vue') },
        {
          path: 'discipline',
          name: 'learn-discipline',
          component: DisciplineModule,
          beforeEnter: () => learnModuleGuard('discipline')
        },
        {
          path: ':id',
          name: 'learn-module',
          component: () => import('@/views/LearnModule.vue'),
          beforeEnter: (to) => learnModuleGuard(to.params.id)
        }
      ]
    },
    // old url, kept for links already shared (page params like ?disc= come along)
    {
      path: '/microlearning',
      redirect: (to) => ({ path: '/learn/discipline', query: to.query, hash: to.hash })
    },
    {
      path: '/profile',
      name: 'profile',
      component: () => import('@/views/ProfilePage.vue'),
      meta: { requiresAuth: true },
      // no accounts outside dev
      beforeEnter: () => (useAuthStore().shouldAuthenticate ? true : '/')
    },
    // the privacy choices of guests and accounts alike; the purposes asked there need analytics.
    // reached from the footer or the profile, never where a disabled page sends the user
    {
      path: '/mes-choix',
      name: 'privacyChoices',
      component: () => import('@/views/PrivacyChoicesPage.vue'),
      meta: { feature: 'analytics', isHidden: true }
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('@/views/AboutPage.vue'),
      meta: { feature: 'about' }
    },
    // hidden: the feature flags and their previews, on dev and staging only
    {
      path: '/features',
      name: 'features',
      component: () => import('@/views/FeaturesPage.vue'),
      meta: { feature: 'featuresPage', isHidden: true }
    },
    { path: '/:pathMatch(.*)*', name: 'NotFound', component: NotFound }
  ]
});

// app-wide params follow the user from page to page; page params (microlearning's disc/screen/step) stay on their page
const CARRIED_QUERY_KEYS = ['lang', 'referer', 'score'];

function hasQueryParams(route: RouteLocationNormalized) {
  return !!Object.keys(route.query).length;
}

// before the auth guard: no login for a page that is off anyway
router.beforeEach((to: RouteLocationNormalized) => {
  const { isFeatureEnabled } = useFeatureFlipStore();
  if (!to.meta.feature || isFeatureEnabled(to.meta.feature)) return true;

  // not '/': it redirects to the chat, which may be the disabled page
  const fallback = router.options.routes.find(
    (route) => route.meta?.feature && !route.meta.isHidden && isFeatureEnabled(route.meta.feature)
  );
  return fallback ? fallback.path : false;
});

router.beforeEach(async (to: RouteLocationNormalized, from: RouteLocationNormalized) => {
  const authStore = useAuthStore();

  if (!authStore.shouldAuthenticate) return true;

  // Wait for Keycloak initialization
  if (authStore.isLoading) {
    await new Promise<void>((resolve) => {
      const unwatch = authStore.$subscribe(() => {
        if (!authStore.isLoading) {
          unwatch();
          resolve();
        }
      });
    });
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    if (to.meta.signupPromptReason) {
      authStore.askToSignUp(to.meta.signupPromptReason);
      // stay on the current page, or land on the home page when the url was opened directly
      return from.matched.length ? false : '/';
    }

    authStore.login(window.location.origin + to.fullPath);
    return false;
  }

  return true;
});

router.beforeEach((to, from, next) => {
  const carried = Object.fromEntries(
    Object.entries(from.query).filter(([key]) => CARRIED_QUERY_KEYS.includes(key))
  );
  if (!hasQueryParams(to) && Object.keys(carried).length) {
    // path, not name: a route with params (/learn/:id) can't be rebuilt from its name alone
    next({ path: to.path, query: carried, hash: to.hash });
  } else {
    next();
  }
});

export default router;
