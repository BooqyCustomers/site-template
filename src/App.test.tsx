import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SiteProvider } from '@bookingsystemadvancedorg/site-kit'
import { json, siteConfig } from '@bookingsystemadvancedorg/site-kit/testing'
import App from './App'

function renderSite() {
  return render(
    <MemoryRouter>
      <SiteProvider>
        <App />
      </SiteProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  sessionStorage.clear()
})

describe('App on SiteProvider', () => {
  it('renders the restaurant from /site-config - its name, legal entity and nav', async () => {
    window.history.replaceState(null, '', '/?restaurang=testkrogen')
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('/site-config')) return json(siteConfig())
      return json({ items: [] })
    })
    vi.stubGlobal('fetch', fetchMock)

    renderSite()

    expect(await screen.findByRole('link', { name: 'Testkrogen - startsida' })).toBeInTheDocument()
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/site-config?slug=testkrogen')
    expect(screen.getAllByRole('link', { name: 'Boka bord' }).length).toBeGreaterThan(0)
    expect(screen.getByText(/Testkrogen AB/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Integritetspolicy' })).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/anar/i)
    expect(document.title).toBe('Testkrogen')
  })

  it('hides booking when the plan has no reservations', async () => {
    window.history.replaceState(null, '', '/?restaurang=testkrogen')
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.includes('/site-config')
        ? json(siteConfig({ features: { reservations: false } }))
        : json({ items: [] })))

    renderSite()

    await screen.findByRole('link', { name: 'Testkrogen - startsida' })
    expect(screen.queryByRole('link', { name: 'Boka bord' })).not.toBeInTheDocument()
  })

  it('shows Presentkort and Evenemang only with those features in the plan', async () => {
    window.history.replaceState(null, '', '/?restaurang=testkrogen')
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.includes('/site-config')
        ? json(siteConfig({ features: { giftCards: true, events: true } }))
        : json({ items: [] })))

    renderSite()

    await screen.findByRole('link', { name: 'Testkrogen - startsida' })
    expect(screen.getAllByRole('link', { name: 'Presentkort' }).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'Evenemang' }).length).toBeGreaterThan(0)
  })

  it('routes /ko whenever the plan has the queue: the SMS link works without sign-ups from the site', async () => {
    window.history.replaceState(null, '', '/?restaurang=testkrogen')
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      url.includes('/site-config')
        ? json(siteConfig({ features: { waitlist: true } }))
        : json({ items: [] })))

    render(
      <MemoryRouter initialEntries={['/ko']}>
        <SiteProvider>
          <App />
        </SiteProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Kö' }, { timeout: 5000 })).toBeInTheDocument()
  })

  it('an unknown or suspended restaurant shows a neutral page, nothing else', async () => {
    window.history.replaceState(null, '', '/?restaurang=nobody')
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'not found' }, 404)))

    renderSite()

    expect(await screen.findByRole('heading', { name: 'Sidan är inte tillgänglig' })).toBeInTheDocument()
  })

  it('a network error offers a retry instead of another restaurant', async () => {
    window.history.replaceState(null, '', '/?restaurang=testkrogen')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))

    renderSite()

    expect(await screen.findByRole('button', { name: 'Försök igen' }, { timeout: 5000 })).toBeInTheDocument()
  })
})
