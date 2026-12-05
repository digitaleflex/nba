#!/usr/bin/env node
// Mesure du système visuel réellement rendu : combien de valeurs distinctes par écran ?
// Usage : node design-scan.cjs --who member|admin|public [--mode desktop,mobile] [--only /admin] [--json out/design.json]
// Compare aux cibles de docs/08-ui/DESIGN_SYSTEM.md (échelle de tailles, de boutons, d'icônes).
const fs = require('fs')
const path = require('path')
const { launchBrowser, routes, newContext, login, visit, parseArgs } = require('./lib.cjs')

// Cibles de l'échelle « Le Registre » pour TOUTE l'application (nombre de valeurs distinctes), à resserrer
// au fil des issues REG-xx. La page seule peut en utiliser moins ; c'est le total qui compte.
const TARGET = { fontSizes: 6, buttonHeights: 4, iconSizes: 4, radii: 4, shadows: 1 }

function measure() {
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' }
  const all = [...document.querySelectorAll('body *')].filter(vis)
  const count = (m, k) => { m[k] = (m[k] || 0) + 1 }
  const fontSizes = {}, radii = {}, shadows = {}, buttonHeights = {}, iconSizes = {}, fonts = {}
  for (const e of all) {
    const cs = getComputedStyle(e)
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { count(fontSizes, cs.fontSize); count(fonts, cs.fontFamily.split(',')[0].replace(/"/g, '').trim()) }
    if (cs.borderTopLeftRadius !== '0px' && parseFloat(cs.borderTopLeftRadius) < 100) count(radii, cs.borderTopLeftRadius)
    if (cs.boxShadow !== 'none') count(shadows, cs.boxShadow.slice(0, 40))
  }
  for (const b of all.filter((e) => e.matches('button,[role=button],a[data-slot=button]'))) count(buttonHeights, Math.round(b.getBoundingClientRect().height) + 'px')
  for (const s of all.filter((e) => e.tagName === 'svg' && e.getBoundingClientRect().width < 64)) count(iconSizes, Math.round(s.getBoundingClientRect().width) + 'px')
  const text = document.body.innerText
  return {
    fontSizes, fonts, radii, shadows, buttonHeights, iconSizes,
    emojis: (text.match(/\p{Extended_Pictographic}/gu) || []).length,
    vouvoiement: (text.match(/\b(vous|votre|vos|Cliquez|Autorisez|Recevez|Installez|Saisissez|Veuillez)\b/g) || []).length,
    tutoiement: (text.match(/\b(tu|ton|ta|tes|toi)\b/gi) || []).length,
  }
}

;(async () => {
  const { who, modes, only } = parseArgs()
  const jsonOut = process.argv.includes('--json') ? process.argv[process.argv.indexOf('--json') + 1] : null
  const browser = await launchBrowser()
  const results = []
  for (const mode of modes) {
    const ctx = await newContext(browser, mode)
    if (who !== 'public') await login(ctx, who)
    for (const route of routes[who].filter((r) => !only || r.includes(only))) {
      const page = await visit(ctx, route)
      const m = await page.evaluate(measure)
      const n = (o) => Object.keys(o).length
      results.push({ who, mode, route, ...m })
      console.log(`${mode.padEnd(8)} ${route.padEnd(34)} tailles=${n(m.fontSizes)} boutons=${n(m.buttonHeights)} icônes=${n(m.iconSizes)} rayons=${n(m.radii)} emojis=${m.emojis} vous=${m.vouvoiement} tu=${m.tutoiement}`)
      await page.close()
    }
    await ctx.close()
  }
  await browser.close()
  if (jsonOut) { fs.mkdirSync(path.dirname(jsonOut), { recursive: true }); fs.writeFileSync(jsonOut, JSON.stringify(results, null, 2)) }
  const agg = {}
  for (const k of Object.keys(TARGET)) { agg[k] = {}; for (const r of results) for (const [v, c] of Object.entries(r[k])) agg[k][v] = (agg[k][v] || 0) + c }
  console.log('\nTotal sur l\'ensemble des écrans mesurés (valeur distincte : occurrences)')
  let over = 0
  for (const [k, max] of Object.entries(TARGET)) {
    const n = Object.keys(agg[k]).length
    if (n > max) over++
    console.log(`  ${k.padEnd(14)} ${String(n).padStart(2)} valeurs (cible ≤ ${max}) ${n > max ? '⚠' : 'OK'}  ${Object.entries(agg[k]).sort((a, b) => b[1] - a[1]).map(([v, c]) => `${v}×${c}`).join(' ')}`.slice(0, 260))
  }
  console.log(`\nÉchelles dépassées : ${over}/${Object.keys(TARGET).length}`)
})().catch((e) => { console.error(e); process.exit(2) })
