// @vitest-environment node
import * as fs from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import viteConfig from '../vite.config'

/** index.html genom byggets HTML-steg, med en påhittad booqy.json. */
const booqy = vi.hoisted(() => ({ prod: {} as Record<string, string>, image: false, name: 'Kök & Bar' }))

vi.mock('node:fs', async (original) => {
  const real = await original<typeof import('node:fs')>()
  return {
    ...real,
    readFileSync: (path: fs.PathOrFileDescriptor, options?: BufferEncoding) =>
      String(path).endsWith('booqy.json')
        ? JSON.stringify({ name: booqy.name, environments: { prod: booqy.prod } })
        : (real.readFileSync as (...args: unknown[]) => unknown)(path, options),
    existsSync: (path: fs.PathLike) =>
      /\/public\/og\.(jpg|png)$/.test(String(path)) ? booqy.image && String(path).endsWith('.jpg') : real.existsSync(path),
  }
})

type HtmlPlugin = { apply?: string; name: string; transformIndexHtml?: unknown }

function builtHtml(prod: Record<string, string>, image = false): string {
  Object.assign(booqy, { prod, image })
  vi.stubEnv('BOOQY_ENV', 'prod')
  vi.stubEnv('VITE_API_BASE_URL', '')
  vi.stubEnv('VITE_MENU_IMAGE_BASE_URL', '')
  const config = (viteConfig as unknown as (env: { mode: string; command: string }) => { plugins: unknown[] })({
    mode: 'production',
    command: 'build',
  })
  let html = fs.readFileSync('index.html', 'utf8')
  for (const plugin of config.plugins.flat() as HtmlPlugin[]) {
    if (plugin.apply !== 'serve' && typeof plugin.transformIndexHtml === 'function') {
      // React-pluginets steg svarar inte med HTML i ett bygge.
      const out = (plugin.transformIndexHtml as (h: string) => unknown)(html)
      if (typeof out === 'string') html = out
    }
  }
  return html
}

const count = (html: string, part: string) => html.split(part).length - 1
const PREVIEW_TAGS = ['og:type', 'og:title', 'og:description', 'og:url', 'og:image', 'twitter:card']

afterEach(() => vi.unstubAllEnvs())

describe('länkförhandsvisning', () => {
  it('har en av varje tagg, med absoluta adresser, när det finns en egen domän', () => {
    const html = builtHtml({ domain: 'example.se' }, true)
    for (const tag of PREVIEW_TAGS) expect(count(html, `"${tag}"`), tag).toBe(1)
    expect(html).toContain('<meta property="og:url" content="https://example.se/" />')
    expect(html).toContain('<meta property="og:image" content="https://example.se/og.jpg" />')
  })

  it('tar namnet bokstavligt, även med $ och citattecken', () => {
    booqy.name = `Bar $' $& "Ett" <två>`
    const html = builtHtml({ domain: 'example.se' })
    booqy.name = 'Kök & Bar'
    const page = /<title>([^<]*)<\/title>/.exec(html)![1]
    const title = page === 'Restaurang' ? "Bar $' $&amp; &quot;Ett&quot; &lt;två>" : page
    expect(html).toContain(`<meta property="og:title" content="${title}" />`)
    expect(count(html, '</title>')).toBe(1)
  })

  it('pekar inte på en bild som inte finns', () => {
    const html = builtHtml({ domain: 'example.se' })
    expect(html).not.toContain('og:image')
    expect(html).toContain('<meta name="twitter:card" content="summary" />')
  })

  it('har inga taggar utan egen domän', () => {
    const html = builtHtml({}, true)
    for (const tag of PREVIEW_TAGS) expect(html).not.toContain(`"${tag}"`)
  })
})

describe('preconnect', () => {
  it('öppnar anslutningen till API:t (med crossorigin) och bilderna (utan)', () => {
    const html = builtHtml({ apiBaseUrl: 'https://api.example.se/v1', menuImageBaseUrl: 'https://img.example.se' })
    expect(html).toContain('<link rel="preconnect" href="https://api.example.se" crossorigin />')
    expect(html).toContain('<link rel="preconnect" href="https://img.example.se" />')
  })

  it('gör inget utan en riktig API-adress', () => {
    const html = builtHtml({})
    expect(html).not.toContain('preconnect')
    expect(html).toContain('https://*.execute-api.eu-north-1.amazonaws.com')
  })
})
