// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Buttons are flat: no glow, halo or drop shadow under them, and no lift on
// hover. Hairlines (inset 0 0 0 1px), top highlights (inset 0 1px 0) and
// focus rings (0 0 0 Npx) are fine; panels and dialogs keep their shadows.
function sheets(): [string, string][] {
  return ['../site.css', '../quality.css'].map((f) => [f, readFileSync(new URL(f, import.meta.url), 'utf8')])
}

// The kit's own stylesheets, so the guard also notices when a kit release
// brings a glow or a hover lift back.
function kitSheets(): [string, string][] {
  const req = createRequire(import.meta.url)
  const dist = join(dirname(req.resolve('@bookingsystemadvancedorg/site-kit/package.json')), 'dist')
  return readdirSync(dist)
    .filter((f) => f.endsWith('.css'))
    .map((f) => ['site-kit/' + f, readFileSync(join(dist, f), 'utf8')])
}

function rules(css: string): [string, string][] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]])
}

const BUTTON =
  /\.action(--\w+)?(:|\s|,|$)|\.btn|burger|picker-button|chip|pill/

function offenders(list: [string, string][], button: RegExp): string[] {
  const out: string[] = []
  for (const [name, css] of list) {
    for (const [sel, body] of rules(css)) {
      if (!button.test(sel)) continue
      for (const d of body.matchAll(/(box-shadow|filter)\s*:\s*([^;]+);/g)) {
        if (d[1] === 'filter' && !d[2].includes('drop-shadow')) continue
        const parts = d[2].split(/,(?![^()]*\))/).map((p) => p.trim())
        for (const p of parts) {
          if (p === 'none' || p.startsWith('var(') || /^0 0 0 \S+ /.test(p)) continue
          if (p.startsWith('inset')) {
            const n = p.match(/-?[\d.]+px/g) ?? []
            if (n.length < 3 || parseFloat(n[2]) === 0) continue
          }
          out.push(name + ': ' + sel.replace(/\s+/g, ' ') + ' { ' + p + ' }')
        }
      }
      if (/:hover/.test(sel) && /transform:\s*translate(Y|3d)?\(\s*(0,\s*)?-/.test(body)) {
        out.push(name + ': ' + sel.replace(/\s+/g, ' ') + ' lifts on hover')
      }
    }
  }
  return out
}

const KIT_BUTTON =
  /\.btn|offer-submit|add-btn|party-btn|checkout-next|order-mobile-bar|bq-btn/

// Selectors where the kit draws an inset hairline outline.
function kitHairlines(): string[] {
  const out = new Set<string>()
  for (const [, css] of kitSheets()) {
    for (const [sel, body] of rules(css)) {
      if (!/box-shadow\s*:\s*inset 0 0 0 /.test(body)) continue
      for (const s of sel.split(',')) out.add(s.trim())
    }
  }
  return [...out]
}

describe('button CSS', () => {
  it('has no glow, halo or drop shadow under buttons and no hover lift', () => {
    expect(offenders(sheets(), BUTTON)).toEqual([])
  })

  it('gets no glow or hover lift from the kit either', () => {
    expect(offenders(kitSheets(), KIT_BUTTON)).toEqual([])
  })

  it('keeps the kit hairlines: never box-shadow none where the kit draws one', () => {
    const hair = new Set(kitHairlines())
    expect(hair.has('.party-btn')).toBe(true)
    const removed: string[] = []
    for (const [name, css] of sheets()) {
      for (const [sel, body] of rules(css)) {
        if (!/box-shadow\s*:\s*none/.test(body)) continue
        for (const s of sel.split(',')) {
          const t = s.trim().replace(/\s+/g, ' ')
          if (hair.has(t)) removed.push(name + ': ' + t)
        }
      }
    }
    expect(removed).toEqual([])
  })

  it('stops the kit add button from growing on hover', () => {
    const css = sheets().map(([, c]) => c).join('\n')
    expect(css).toMatch(/\.add-btn:hover:not\(:disabled\)\s*\{\s*transform:\s*none;/)
  })
})
