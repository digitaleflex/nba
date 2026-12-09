#!/usr/bin/env node
// Mesures automatiques : axe-core (WCAG 2.1 A/AA), zones tactiles, textes < 12 px, débordement horizontal.
// Usage : node a11y.cjs --who member|admin|public [--mode desktop,mobile] [--only /admin] [--json out/a11y.json] [--baseline baseline.json] [--confirm]
// Code de sortie : 1 si au moins une violation axe d'impact « serious » ou « critical » (utilisable en CI).
// Avec --baseline : ne sort 1 que sur les violations NOUVELLES (règle inconnue ou
// nombre de nœuds supérieur à la référence). La référence ne peut que baisser (#384).
const fs = require('fs')
const path = require('path')
const axeSource = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const { launchBrowser, routes, newContext, login, visit, parseArgs } = require('./lib.cjs')

function baselineKey(who, mode, route, rule) {
  return `${who}|${mode}|${route}|${rule}`
}

// Référence des violations connues : { "<who>|<mode>|<route>|<rule>": <nœuds max> }.
// Format du fichier : { "entries": { ... } } (champs libres ignorés).
function loadBaseline(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'))
  return raw.entries || {}
}

function metrics() {
  const de = document.documentElement
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
  const clickable = [...document.querySelectorAll('a,button,[role=button],input[type=checkbox],select')].filter(visible)
  const small = (px) => clickable.filter((e) => { const r = e.getBoundingClientRect(); return r.height < px || r.width < px }).length
  const tinyText = [...document.querySelectorAll('body *')].filter((e) => {
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false
    return visible(e) && parseFloat(getComputedStyle(e).fontSize) < 12
  }).length
  return {
    horizontalOverflowPx: Math.max(0, de.scrollWidth - de.clientWidth),
    targetsUnder24px: small(24),     // WCAG 2.5.8 (AA)
    targetsUnder44px: small(44),     // recommandation Apple/Google
    textUnder12px: tinyText,
  }
}

async function auditRoute(ctx, who, mode, route) {
  const page = await visit(ctx, route)
  const m = await page.evaluate(metrics)
  await page.addScriptTag({ content: axeSource })
  const violations = await page.evaluate(async () => {
    const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, example: v.nodes[0] && v.nodes[0].target.join(' ') }))
  })
  await page.close()
  return { who, mode, route, ...m, violations }
}

async function auditRouteFresh(browser, who, mode, route) {
  const ctx = await newContext(browser, mode)
  if (who !== 'public') await login(ctx, who)
  try {
    return await auditRoute(ctx, who, mode, route)
  } finally {
    await ctx.close()
  }
}

function flagRegressions(who, results, baseline) {
  let count = 0
  for (const r of results) {
    for (const v of r.violations.filter((x) => ['serious', 'critical'].includes(x.impact))) {
      const known = baseline[baselineKey(who, r.mode, r.route, v.id)] ?? 0
      v.baseline = known
      v.regression = v.nodes > known
      if (v.regression) {
        count += v.nodes - known
        console.log(`  RÉGRESSION ${v.id} sur ${r.route} (${r.mode}) : ${v.nodes} nœuds (référence : ${known})`)
      }
    }
  }
  return count
}

;(async () => {
  const { who, modes, only } = parseArgs()
  const jsonIdx = process.argv.indexOf('--json')
  const jsonOut = jsonIdx >= 0 ? process.argv[jsonIdx + 1] : null
  const baseIdx = process.argv.indexOf('--baseline')
  const baselinePath = baseIdx >= 0 ? process.argv[baseIdx + 1] : null
  const baseline = baselinePath ? loadBaseline(baselinePath) : null
  const confirm = process.argv.includes('--confirm')
  const list = routes[who].filter((r) => !only || r.includes(only))
  const browser = await launchBrowser()
  const results = []
  let blocking = 0
  let regressions = 0
  for (const mode of modes) {
    const ctx = await newContext(browser, mode)
    if (who !== 'public') await login(ctx, who)
    for (const route of list) {
      const r = await auditRoute(ctx, who, mode, route)
      blocking += r.violations
        .filter((v) => ['serious', 'critical'].includes(v.impact))
        .reduce((n, v) => n + v.nodes, 0)
      results.push(r)
      console.log(`${mode.padEnd(8)} ${route.padEnd(34)} overflow=${r.horizontalOverflowPx} <24px=${r.targetsUnder24px} <44px=${r.targetsUnder44px} <12px=${r.textUnder12px} axe=${r.violations.map((v) => `${v.id}:${v.nodes}`).join(',') || 'OK'}`)
    }
    await ctx.close()
  }
  if (baseline) {
    regressions = flagRegressions(who, results, baseline)
    // Les rendus partiels sous charge (hydratation incomplète) peuvent créer
    // de faux positifs : on re-vérifie chaque régression isolément avant d'échouer.
    if (confirm && regressions > 0) {
      console.log('\nConfirmation des régressions (re-vérification isolée)…')
      for (const r of results.filter((x) => x.violations.some((v) => v.regression))) {
        const fresh = await auditRouteFresh(browser, r.who, r.mode, r.route)
        Object.assign(r, fresh)
      }
      regressions = flagRegressions(who, results, baseline)
    }
  }
  await browser.close()
  if (jsonOut) { fs.mkdirSync(path.dirname(jsonOut), { recursive: true }); fs.writeFileSync(jsonOut, JSON.stringify(results, null, 2)) }
  console.log(`\nViolations axe serious/critical : ${blocking}`)
  if (baseline) {
    console.log(`Régressions vs référence : ${regressions}`)
    process.exit(regressions > 0 ? 1 : 0)
  }
  process.exit(blocking > 0 ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
