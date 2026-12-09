import { createRouter } from '@tanstack/react-router'
import { localeRewrite } from './i18n'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  let currentHref = () => ''
  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPendingMinMs: 150,
    defaultViewTransition: true,
    rewrite: localeRewrite(() => currentHref()),
  })
  currentHref = () => router.state.location.publicHref
  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
