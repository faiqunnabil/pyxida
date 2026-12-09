import { createRootRoute, HeadContent, Link, Outlet, Scripts, useRouterState } from '@tanstack/react-router'
import { ChevronDown } from 'lucide-react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { categoryInfo, categories, sectionUrls } from '../opportunity'
import sheet from '../styles.css?url'
import { sitePath } from '../site'
import { localeOf, translate, useLocale, useT } from '../i18n'
import { ThemeToggle, themeScript } from '../components/theme-toggle'

export const Route = createRootRoute({
  beforeLoad: ({ location }) => ({ locale: localeOf(location.publicHref) }),
  head: ({ match }) => {
    const t = (text: string) => translate(match.context.locale, text)
    return {
      meta: [
        { charSet: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { title: t('Pyxida | Verified Opportunities') },
        {
          name: 'description',
          content: t(
            'Verified jobs, conferences, student exchanges, scholarships, fellowships, workshops, and competitions in Indonesia and abroad.',
          ),
        },
      ],
      links: [
        { rel: 'stylesheet', href: sheet },
        { rel: 'icon', type: 'image/svg+xml', href: sitePath('/pyxida.svg') },
        { rel: 'alternate', type: 'application/rss+xml', title: t('Pyxida new listings'), href: sitePath('/feed.xml') },
      ],
    }
  },
  component: Root,
  pendingComponent: () => <Status title="Loading the catalogue…" />,
  errorComponent: () => <Status title="This page could not load" detail="Try reloading the page." />,
  notFoundComponent: () => <Status title="Page not found" detail="Check the address or browse the current listings." />,
})

function Status({ title, detail }: { title: string; detail?: string }) {
  const t = useT()
  return (
    <main className="wrap status-page" id="main" tabIndex={-1}>
      {detail ? <h1>{t(title)}</h1> : <output>{t(title)}</output>}
      {detail && <p>{t(detail)}</p>}
      {detail && <Link to="/">{t('Back to the catalogue')}</Link>}
    </main>
  )
}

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
  const t = useT()
  const menuHandlers = mobile ? { onClick: closeOnCurrentLink, onKeyDown: closeOnEscape } : {}
  return (
    <>
      <Link to="/" activeOptions={{ exact: true }} {...menuHandlers}>
        {t(mobile ? 'All opportunities' : 'All')}
      </Link>
      {categories.map((category) => (
        <Link key={category} to="/$section" params={{ section: sectionUrls[category] }} {...menuHandlers}>
          {t(categoryInfo[category].name)}
        </Link>
      ))}
    </>
  )
}

/** A full page load, so the whole page, its title and the server's answer switch language together. */
function LanguageSwitch() {
  const locale = useLocale()
  const href = useRouterState({ select: (state) => state.location.href })
  const other = locale === 'id' ? 'en' : 'id'
  return (
    <a className="lang-switch" href={sitePath(other === 'id' ? `/id${href}` : href)} hrefLang={other} lang={other}>
      {other === 'id' ? 'Indonesia' : 'English'}
    </a>
  )
}

function Root() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const locale = useLocale()
  const t = useT()
  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <HeadContent />
      </head>
      <body>
        <a className="skip" href="#main">
          {t('Skip to content')}
        </a>
        <header className="site-header">
          <div className="wrap header-inner">
            <Link to="/" className="wordmark" aria-label={t('Pyxida home')}>
              <img className="wordmark-mark" src={sitePath('/pyxida.svg')} width="28" height="28" alt="" />
              Pyxida<span className="wordmark-period">.</span>
            </Link>
            <nav className="primary-nav" aria-label={t('Opportunity categories')}>
              <CategoryLinks />
            </nav>
            <div className="header-links">
              <Link className="method-link" to="/assistant">
                {t('Ask Pyxida')}
              </Link>
              <Link className="method-link" to="/upcoming">
                {t('Upcoming')}
              </Link>
              <Link className="method-link" to="/verification">
                {t('Sources and verification')}
              </Link>
              <Link className="method-link" to="/saved">
                {t('Saved')}
              </Link>
              <LanguageSwitch />
              <ThemeToggle />
            </div>
            <details className="mobile-menu" key={pathname}>
              <summary onKeyDown={closeOnEscape}>
                {t('Browse')} <ChevronDown size={17} aria-hidden="true" />
              </summary>
              <nav aria-label={t('Opportunity categories')}>
                <CategoryLinks mobile />
                <Link to="/assistant" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  {t('Ask Pyxida')}
                </Link>
                <Link to="/upcoming" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  {t('Upcoming programmes')}
                </Link>
                <Link to="/verification" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  {t('Sources and verification')}
                </Link>
                <Link to="/saved" onClick={closeOnCurrentLink} onKeyDown={closeOnEscape}>
                  {t('Saved listings')}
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
            <p className="credit">
              {t('Built and maintained by')} <strong>Ablebil</strong>
            </p>
            <Link to="/verification">{t('Verification method')}</Link>
          </div>
        </footer>
        <Scripts />
      </body>
    </html>
  )
}
