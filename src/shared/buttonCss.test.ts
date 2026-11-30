// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Buttons are flat: no glow, halo or drop shadow under them, and no lift on
// hover. Hairlines (inset 0 0 0 1px), top highlights (inset 0 1px 0) and
// focus rings (0 0 0 Npx) are fine; panels and dialogs keep their shadows.
function sheets(): [string, string][] {
  return ['../site.css', '../quality.css'].map((f) => [f, readFileSync(new URL(f, import.meta.url), 'utf8')])
}

const BUTTON =
  /\.action(--\w+)?(:|\s|,|$)|\.btn|burger|picker-button|chip|pill/

function offenders(): string[] {
  const out: string[] = []
  for (const [name, css] of sheets()) {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim()
      if (!BUTTON.test(sel)) continue
      for (const d of m[2].matchAll(/(box-shadow|filter)\s*:\s*([^;]+);/g)) {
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
      if (/:hover/.test(sel) && /transform:\s*translate(Y|3d)?\(\s*(0,\s*)?-/.test(m[2])) {
        out.push(name + ': ' + sel.replace(/\s+/g, ' ') + ' lifts on hover')
      }
    }
  }
  return out
}

describe('button CSS', () => {
  it('has no glow, halo or drop shadow under buttons and no hover lift', () => {
    expect(offenders()).toEqual([])
  })

  it('flattens the kit buttons that carry an outer shadow', () => {
    const css = sheets().map(([, c]) => c).join('\n')
    for (const sel of ['.add-btn', '.bq-btn--primary', '.checkout-cta .checkout-next', '.order-mobile-bar', '[data-bq-glide]::before', '.btn-primary:hover:not(:disabled)', '.btn-secondary:hover:not(:disabled)']) {
      expect(css, sel).toContain(sel)
    }
  })
})
