import { createRouter } from '@tanstack/react-router'
import { localeRewrite } from './i18n'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPendingMinMs: 150,
    defaultViewTransition: true,
    rewrite: localeRewrite(),
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
