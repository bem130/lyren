// Run after ./x progress and ./x dashboard with Playwright and Chromium.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { chromium } from 'playwright'

const work = new URL('../../.work/', import.meta.url)
const raw = await readFile(new URL('progress.json', work), 'utf8')
const snapshot = JSON.parse(raw)
const cases = snapshot.shards.flatMap(s => s.cases)
const pending = cases.filter(c => Object.values(c.claims).includes('pending'))

test('Piping the terminal view prints a plain overview without a compiler', () => {
  const summary = execFileSync('./x', ['tui', '.work/progress.json'], {
    encoding:'utf8', env:{...process.env, LYREN:'/not-installed'}
  })
  assert.ok(summary.includes(snapshot.caseCount.toLocaleString('en-US') + ' cases'))
  assert.ok(summary.includes(pending.length.toLocaleString('en-US') + ' cases'))
  assert.match(summary, /Linked issues/)
  assert.ok(!summary.includes('\x1b'))
})

test('The generator agrees with the cases and the manifest', async () => {
  const list = new URL('../../lyren/.x/runner/shards.txt', import.meta.url)
  const paths = (await readFile(list, 'utf8')).trim().split('\n')
  assert.deepEqual(snapshot.shards.map(s => s.source), paths)
  assert.equal(new Set(cases.map(c => c.id)).size, snapshot.caseCount)
  for (const status of ['pass','pending']) {
    const claims = cases.flatMap(c => Object.values(c.claims))
    assert.equal(snapshot.claims[status], claims.filter(s => s === status).length)
    for (const [phase, counts] of Object.entries(snapshot.phases)) {
      assert.equal(counts[status], cases.filter(c => c.claims[phase] === status).length)
    }
  }
  assert.equal(snapshot.rules.length, Object.values(snapshot.ruleCounts).reduce((a,b) => a+b))
})

async function open(t, url) {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  t.after(() => assert.deepEqual(errors, []))
  await page.goto(url.href)
  return page
}

async function choose(page, action, value) {
  const selected = page.waitForEvent('filechooser')
  await page.locator('[data-action=' + action + ']').click()
  await (await selected).setFiles({
    name: 'progress.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value))
  })
}

test('The offline dashboard drills down to the cases, rules and handoff', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  assert.equal(await page.locator('.phase:not(.labels)').count(), Object.keys(snapshot.phases).length)
  await page.getByText('Pending claims', {exact:true}).click()
  assert.match(await page.getByRole('status').innerText(), new RegExp('of ' + pending.length + ' cases'))
  await page.getByRole('searchbox').fill(pending[0].id)
  assert.equal(await page.locator('tbody code').first().innerText(), pending[0].id)
  await page.getByText('Reset', {exact:true}).click()
  await page.getByText('Next', {exact:true}).click()
  await page.getByRole('status').filter({hasText: /^26–/}).waitFor()
  assert.equal(await page.locator('tbody code').first().innerText(), cases[25].id)
  await page.getByText('Overview', {exact:true}).click()
  await page.getByText('Models only', {exact:true}).click()
  await page.locator('select[name=group]').waitFor()
  const model = snapshot.ruleCounts.model
  assert.equal(await page.locator('tbody tr').count(), Math.min(model,25))
  await page.getByText('Overview', {exact:true}).click()
  await page.locator('.area-links a').first().click()
  await page.locator('details[open]').waitFor()
  assert.equal(await page.locator('details').count(), snapshot.areas.length)
  for (const width of [390, 1360]) {
    await page.setViewportSize({width, height:850})
    for (const pageName of ['Overview', 'Rules', 'Cases', 'Work areas', 'Issues']) {
      await page.getByRole('navigation').getByText(pageName).click()
      await page.locator('nav [aria-current]').filter({hasText:pageName}).waitFor()
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    }
  }
})

test('The standalone viewer can open and compare files without any build tools', async t => {
  const page = await open(t, new URL('index.html', import.meta.url))
  await choose(page, 'open', snapshot)
  await page.locator('.tiles').waitFor()
  const base = structuredClone(snapshot)
  const c = base.shards.flatMap(s => s.cases).find(c => c.id === pending[0].id)
  const phase = Object.keys(c.claims).find(p => c.claims[p] === 'pending')
  c.claims[phase] = 'pass'
  for (const counts of [base.claims, base.phases[phase]]) {
    counts.pass++
    counts.pending--
  }
  await choose(page, 'compare', base)
  assert.equal(await page.locator('.tile:has(i.clock) .diff').innerText(), '+1')
  await page.locator('[data-action=clear]').click()
  await choose(page, 'open', { ...snapshot, caseCount: 0 })
  await page.locator('[role=alert]:not(:empty)').waitFor()
  assert.equal(await page.locator('.tiles').count(), 1)
  const unsafe = structuredClone(snapshot)
  unsafe.areas[0].next = '[bad](javascript:alert(1)) <img src=x onerror=alert(1)>'
  await choose(page, 'open', unsafe)
  await page.locator('.area-links a').first().click()
  await page.locator('details[open]').waitFor()
  assert.equal(await page.locator('img, a[href^="javascript:"]').count(), 0)
  assert.match(await page.locator('details[open]').innerText(), /<img/)
})

test('The served viewer picks up a new JSON file on reload', async t => {
  const page = await open(t, new URL('about:blank'))
  let value = snapshot
  await page.route('http://localhost/**', route => {
    const path = new URL(route.request().url()).pathname.slice(1)
    if (path === 'progress.json') return route.fulfill({ json: value })
    if (['index.html','style.css','snapshot.js','dashboard.js'].includes(path)) {
      return route.fulfill({ path: '.x/dashboard/' + path })
    }
    return route.abort()
  })
  await page.goto('http://localhost/index.html')
  await page.locator('.revision').filter({hasText:snapshot.revision.slice(0, 9)}).waitFor()
  value = { ...snapshot, revision: 'b'.repeat(40) }
  await page.reload()
  await page.locator('.revision').filter({hasText:'bbbbbbbbb'}).waitFor()
  value = { ...snapshot, schemaVersion: 999 }
  await page.reload()
  await page.getByRole('alert').filter({hasText:'schemaVersion'}).waitFor()
  assert.equal(await page.locator('.tiles').count(), 0)
})

test('The collector preserves direct, file, rule and work area links', async () => {
  const data = await readFile(new URL('../progress/issues.txt', import.meta.url), 'utf8')
  const direct = data.split('\n').filter(Boolean).map(line => {
    const [target, number] = line.split(' #')
    const kind = /^R\d{3}$/.test(target) ? 'rule' : 'case'
    return {number:Number(number), kind, target}
  })
  assert.deepEqual(snapshot.issueLinks.slice(0, direct.length), direct)
  const linked = (n, kind) => snapshot.issueLinks.filter(x => x.number === n && x.kind === kind)
    .map(x => x.target)
  assert.ok(linked(3114, 'case').includes('RUN.PROG.142'))
  assert.ok(linked(77, 'source').includes('inference/operators/groups.lyr'))
  assert.ok(linked(77, 'area').some(name => name.includes('Syntax')))
  const numeric = linked(71, 'rule')
  assert.ok(numeric.includes('R096') && numeric.includes('R141') && numeric.includes('R190'))
  assert.ok(!numeric.includes('R142'))
  assert.ok(linked(66, 'rule').includes('R141'))
})

test('Issues lead to the exact cases, rules and work areas', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  await page.getByRole('navigation').getByText('Issues').click()
  await page.getByRole('searchbox').fill('#3114')
  const row = page.getByRole('row').filter({hasText: '#3114'})
  assert.equal(await row.locator('a.external').first().getAttribute('href'),
    'https://github.com/ubugeeei-prod/lyren/issues/3114')
  await row.locator('a[href^="#cases?"]').first().click()
  await page.locator('tbody code').filter({hasText:'RUN.PROG.142'}).waitFor()
  await page.getByRole('navigation').getByText('Rules').click()
  await page.getByRole('searchbox', {name:/Rule/}).fill('#71')
  await page.locator('tbody code').filter({hasText:'R096'}).waitFor()
  await page.getByRole('navigation').getByText('Work areas').click()
  await page.getByRole('searchbox', {name:/Work area/}).fill('#77')
  assert.equal(await page.locator('details').count(), 1)
  assert.match(await page.locator('details summary').innerText(), /Syntax/)
})

test('Issue metadata is optional, validated and rendered as text', async t => {
  const page = await open(t, new URL('dashboard.html', work))
  const legacy = { ...snapshot, issueLinks:undefined, issues:undefined }
  await choose(page, 'open', legacy)
  await page.locator('.issue-summary').waitFor({state:'detached'})
  await choose(page, 'open', { ...snapshot, issues:undefined })
  await page.locator('.issue-summary').filter({hasText:'unverified'}).waitFor()
  const issue = { number:3114, state:'OPEN', title:'<img src=x> Example' }
  await choose(page, 'open', { ...snapshot, issues:[issue] })
  await page.locator('.issue-summary').filter({hasText:'1 open'}).click()
  await page.locator('select[name=state]').selectOption('OPEN')
  assert.equal(await page.locator('tbody tr').count(), 1)
  assert.equal(await page.locator('img').count(), 0)
  assert.match(await page.locator('tbody').innerText(), /<img src=x>/)
  await page.locator('a[href*="scope=source"]').first().click()
  await page.locator('select[name=scope]').waitFor()
  const paths = snapshot.issueLinks.filter(x => x.number === 3114 && x.kind === 'source')
  const expected = snapshot.shards.filter(s => paths.some(x => x.target === s.source))
  assert.ok(expected.length > 0)
  assert.equal(await page.locator('tbody code').first().innerText(), expected[0].cases[0].id)
  await choose(page, 'open', { ...snapshot, issues:[{ ...issue, state:'passing' }] })
  await page.getByRole('alert').filter({hasText:'issue metadata'}).waitFor()
  await choose(page, 'open', { ...snapshot, issueLinks:[{number:0, kind:'rule', target:'R001'}] })
  await page.getByRole('alert').filter({hasText:'issue link'}).waitFor()
})
