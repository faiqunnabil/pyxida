import { createRootRoute, HeadContent, Link, Outlet, Scripts, useRouterState } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { categoryInfo, categories, sectionUrls } from '../opportunity'
import sheet from '../styles.css?url'
import { sitePath } from '../site'
import { ThemeToggle, themeScript } from '../components/theme-toggle'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Pyxida | Verified Opportunities' },
      {
        name: 'description',
        content:
          'Verified jobs, conferences, student exchanges, scholarships, fellowships, workshops, and competitions in Indonesia and abroad.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: sheet },
      { rel: 'icon', type: 'image/svg+xml', href: sitePath('/pyxida.svg') },
      { rel: 'alternate', type: 'application/rss+xml', title: 'Pyxida new listings', href: sitePath('/feed.xml') },
    ],
  }),
  component: Root,
  pendingComponent: () => (
    <main className="wrap status-page" id="main" tabIndex={-1}>
      <output>Loading the catalogue…</output>
    </main>
  ),
  errorComponent: () => (
    <main className="wrap status-page" id="main" tabIndex={-1}>
      <h1>This page could not load</h1>
      <p>Try reloading the page.</p>
      <Link to="/">Back to the catalogue</Link>
    </main>
  ),
  notFoundComponent: () => (
    <main className="wrap status-page" id="main" tabIndex={-1}>
      <h1>Page not found</h1>
      <p>Check the address or browse the current listings.</p>
      <Link to="/">Back to the catalogue</Link>
    </main>
  ),
})

function closeMenu(target: HTMLElement) {
  const menu = target.closest('details')
  if (!menu?.open) return
  menu.open = false
  menu.querySelector('summary')?.focus()
}

function closeOnEscape(event: KeyboardEvent<HTMLElement>) {
  if (event.key === 'Escape') closeMenu(event.currentTarget)
}

function closeOnCurrentLink(event: MouseEvent<HTMLAnchorElement>) {
  if (event.currentTarget.getAttribute('aria-current') === 'page') closeMenu(event.currentTarget)
}

function CategoryLinks({ mobile = false }: { mobile?: boolean }) {
  const menuHandlers = mobile ? { onClick: closeOnCurrentLink, onKeyDown: closeOnEscape } : {}
  return (
    <>
      <Link to="/" activeOptions={{ exact: true }} {...menuHandlers}>
        {mobile ? 'All opportunities' : 'All'}
      </Link>
      {categories.map((category) => (
        <Link key={category} to="/$section" params={{ section: sectionUrls[category] }} {...menuHandlers}>
          {categoryInfo[category].name}
        </Link>
      ))}
    </>
  )
}

function Root() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="wrap header-inner">
            <Link to="/" className="wordmark" aria-label="Pyxida home">
              <img className="wordmark-mark" src={sitePath('/pyxida.svg')} width="28" height="28" alt="" />
              Pyxida<span className="wordmark-period">.</span>
            </Link>
            <nav className="primary-nav" aria-label="Opportunity categories">
              <CategoryLinks />
            </nav>
            <div className="header-links">
              <Link className="method-link" to="/assistant">
                Ask Pyxida
              </Link>
              <Link className="method-link" to="/upcoming">
                Upcoming
              </Link>
              <Link className="method-link" to="/verification">
                Sources and verification
              </Link>
              <Link className="method-link" to="/saved">
                Saved
              </Link>
              <ThemeToggle />
            </div>
            <details className="mobile-menu" key={pathname}>
              <summary onKeyDown={closeOnEscape}>
                Browse <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <nav aria-label="Opportunity categories">
                <CategoryLinks mobile />
                <Link to="/assistant" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  Ask Pyxida
                </Link>
                <Link to="/upcoming" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  Upcoming programmes
                </Link>
                <Link to="/verification" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  Sources and verification
                </Link>
                <Link to="/saved" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  Saved listings
                </Link>
              </nav>
            </details>
          </div>
        </header>
        <Outlet />
        <footer className="site-footer">
          <div className="wrap footer-inner">
            <Link to="/" className="wordmark footer-brand">
              Pyxida<span className="wordmark-period">.</span>
            </Link>
            <Link to="/verification">Verification method</Link>
          </div>
        </footer>
        <Scripts />
      </body>
    </html>
  )
}
