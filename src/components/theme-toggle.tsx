import { Moon, Sun } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { useT } from '../i18n'

/** Runs in the document head before first paint, so a saved theme never flashes the other one. */
export const themeScript = `try{var t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

const systemDark = () => matchMedia('(prefers-color-scheme: dark)')

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  systemDark().addEventListener('change', onChange)
  return () => {
    observer.disconnect()
    systemDark().removeEventListener('change', onChange)
  }
}

function isDark() {
  const theme = document.documentElement.dataset.theme
  return theme ? theme === 'dark' : systemDark().matches
}

export function ThemeToggle() {
  const t = useT()
  const dark = useSyncExternalStore(subscribe, isDark, () => false)

  function toggle() {
    const theme = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('theme', theme)
    } catch {}
  }

  return (
    <button className="theme-toggle" type="button" aria-pressed={dark} onClick={toggle} title={t('Dark mode')}>
      {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
      <span className="sr-only">{t('Dark mode')}</span>
    </button>
  )
}
