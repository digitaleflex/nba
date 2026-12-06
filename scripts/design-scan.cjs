/* eslint-disable @typescript-eslint/no-require-imports -- scripts/*.cjs : CommonJS imposé (cohérent avec scripts/audit/*.cjs) */
'use strict'
// design-scan — garde-fou statique du design system (sans dépendance).
//
// Vérifie, sur les sources JSX/TSX :
//   1. toute page applicative hors `(auth)` utilise Page / PageHeader ;
//   2. aucun `<h1>` brut hors `(auth)` (passer par PageHeader `title`) ;
//   3. tout défilement horizontal (`overflow-x-auto|scroll`) expose un `aria-label`.
//
// Usage : node scripts/design-scan.cjs [--json] [--out <fichier>]
//   --json  affiche le rapport JSON sur stdout (défaut : résumé lisible).
//   --out   écrit le rapport JSON (défaut : ./design-scan-report.json).
// Le résumé Markdown est ajouté à $GITHUB_STEP_SUMMARY quand elle est définie.
// Code de sortie : 1 si au moins une violation, 0 sinon
// (le job CI reste `continue-on-error: true`, donc informatif non bloquant).

const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const SRC = path.join(ROOT, 'src')
const EXTENSIONS = new Set(['.tsx', '.jsx'])

const TARGETS = {
  pagesSansPageHeader: 0,
  h1Bruts: 0,
  overflowSansLabel: 0,
}

function parseArgs(argv) {
  const out = { json: false, outFile: path.join(ROOT, 'design-scan-report.json') }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--json') out.json = true
    if (argv[i] === '--out' && argv[i + 1]) out.outFile = path.resolve(argv[i + 1])
  }
  return out
}

function walk(dir, files) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, files)
    else if (EXTENSIONS.has(path.extname(entry.name))) files.push(full)
  }
  return files
}

function lineOf(content, index) {
  return content.slice(0, index).split('\n').length
}

function isExempted(rel) {
  // Groupe de routes (auth) et routes API : hors périmètre des règles 1 et 2.
  return rel.includes('(auth)') || rel.includes(`${path.sep}api${path.sep}`) || /(^|\/)api\//.test(rel)
}

// Heuristique : découpe les balises ouvrantes JSX en ignorant les `>` dans les chaînes.
const TAG_RE = /<([A-Za-z][\w.]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/g

function scanFile(full) {
  const rel = path.relative(ROOT, full)
  const content = fs.readFileSync(full, 'utf8')
  const exempted = isExempted(rel)
  const violations = []

  const isPage = /(^|\/)page\.(tsx|jsx)$/.test(rel)
  if (isPage && !exempted && !content.includes('PageHeader')) {
    violations.push({ file: rel, line: 1, rule: 'page-sans-pageheader', message: 'page sans Page/PageHeader (@nba/design-system)' })
  }

  if (!exempted) {
    const h1Re = /<h1(?=[\s>])/g
    let m
    while ((m = h1Re.exec(content)) !== null) {
      violations.push({ file: rel, line: lineOf(content, m.index), rule: 'h1-brut', message: '<h1> brut : utiliser PageHeader title' })
    }
  }

  let tag
  TAG_RE.lastIndex = 0
  while ((tag = TAG_RE.exec(content)) !== null) {
    const [text] = tag
    if (/overflow-x-(auto|scroll)/.test(text) && !/aria-label=/.test(text)) {
      violations.push({ file: rel, line: lineOf(content, tag.index), rule: 'overflow-sans-label', message: 'overflow-x sans aria-label' })
    }
  }

  return violations
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const started = Date.now()

  const files = SRC && fs.existsSync(SRC) ? walk(SRC, []) : []
  const violations = files.flatMap(scanFile)

  const count = (rule) => violations.filter((v) => v.rule === rule).length
  const report = {
    outil: 'design-scan',
    dureeMs: Date.now() - started,
    fichiersAnalyses: files.length,
    totaux: {
      pagesSansPageHeader: count('page-sans-pageheader'),
      h1Bruts: count('h1-brut'),
      overflowSansLabel: count('overflow-sans-label'),
    },
    cibles: TARGETS,
    violations,
  }
  const conforme = violations.length === 0

  fs.writeFileSync(args.outFile, JSON.stringify(report, null, 2) + '\n')

  const summary = [
    '### Design-scan — conformité au design system',
    '',
    `- Fichiers analysés : **${report.fichiersAnalyses}** (${report.dureeMs} ms)`,
    `- Pages sans PageHeader : **${report.totaux.pagesSansPageHeader}** (cible ${TARGETS.pagesSansPageHeader})`,
    `- \`<h1>\` bruts : **${report.totaux.h1Bruts}** (cible ${TARGETS.h1Bruts})`,
    `- overflow-x sans aria-label : **${report.totaux.overflowSansLabel}** (cible ${TARGETS.overflowSansLabel})`,
    `- Verdict : ${conforme ? '✅ conforme' : '⚠️ écarts détectés (informatif, non bloquant)'}`,
    '',
    'Rapport complet : artefact `design-scan-report`.',
  ].join('\n')

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n')
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log(summary)
    for (const v of violations) console.log(`- ${v.file}:${v.line} [${v.rule}] ${v.message}`)
  }

  process.exitCode = conforme ? 0 : 1
}

main()
