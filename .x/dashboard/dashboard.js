// Static client for progress.json. Embedded, served and user-selected snapshots
// all cross the same validation boundary. No source files or Git access needed.
'use strict'

const paths = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  cases: 'm3 7 9-4 9 4-9 4z M3 12l9 4 9-4 M3 17l9 4 9-4',
  rules: 'M12 5Q7 2 2 4v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15',
  areas: 'M3 5h7l2 3h9v12H3z M3 11h18',
  issues: 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9 M14 12a2 2 0 1 1-2-2 2 2 0 0 1 2 2',
  compare: 'M6 3v12m-3-3 3 3 3-3 M18 21V9m-3 3 3-3 3 3 M13 5h8M3 19h8',
  download: 'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
  open: 'M2 17V5h8l2 3h9v3 M2 19l3-7h17l-3 7z',
  check: 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9 M8 12l3 3 5-6',
  clock: 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9 M12 7v5l3 2',
  commit: 'M2 12h5m10 0h5 M17 12a5 5 0 1 1-5-5 5 5 0 0 1 5 5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  next: 'm9 6 6 6-6 6',
  external: 'M6 18 18 6 M7 6h11v11',
  search: 'M17 10a7 7 0 1 1-7-7 7 7 0 0 1 7 7 M15 15l6 6',
  close: 'M6 6l12 12M6 18 18 6',
  info: 'M21 12a9 9 0 1 1-9-9 9 9 0 0 1 9 9 M12 11v5 M12 7v.5'
}
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
const logo = `<svg class="logo" aria-hidden="true" viewBox="0 0 36 36">
  <path d="M3 6C6 6 7 8 7 12V17Q7 28 18 28T29 17V12Q29 6 33 6
   M9 8H27M13 9V18Q13 23 18 23T23 18V9M18 3V18M18 28V32M11 32H25"/></svg>`
const esc = v => String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
const url = (page, args) => '#' + page + (args ? '?' + new URLSearchParams(args) : '')
const link = (page, label, args) => `<a class="more" href="${esc(url(page, args))}">
  ${esc(label)} ${icon('arrow')}</a>`
const source = (path, label) => `<a class="external" target="_blank" rel="noopener"
  href="${repo}/blob/${data.revision}/${esc(path)}">${esc(label)} ${icon('external')}</a>`
let data, previous
const root = document.createElement('div')
document.body.append(root)
const $ = selector => root.querySelector(selector)
const date = d => new Date(d.generatedAt).toLocaleString('en-GB', {
  timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit'
}) + ' UTC'
const short = d => d.revision.slice(0, 9)

function delta(value, base) {
  if (!previous) return ''
  if (base == null) return '<small class="diff">new</small>'
  const change = value - base
  if (!change) return ''
  return `<small class="diff">${change > 0 ? '+' : ''}${fmt(change)}</small>`
}

function render() {
  const [key, query] = location.hash.slice(1).split('?')
  const page = has(pages, key) ? key : 'overview'
  const nav = Object.entries(pages).map(([id, name]) =>
    `<a href="#${id}" ${page === id ? 'aria-current="page"' : ''}>${icon(id)}${name}</a>`).join('')
  const controls = `<button data-action="open">${icon('open')} Open JSON</button>
    <button data-action="compare">${icon('compare')} Compare</button>
    <button data-action="download" aria-label="Download JSON" title="Download JSON">
    ${icon('download')}</button>`
  root.innerHTML = `<header><div class="wrap bar"><a href="#overview" class="brand">
    ${logo}Lyren</a><nav>${nav}</nav><a class="revision" target="_blank" rel="noopener"
    href="${repo}/commit/${data.revision}">${icon('commit')}${short(data)} ${icon('external')}</a>
    </div></header><main class="wrap"><section class="heading"><div>
    <h1>${page === 'overview' ? 'Project progress' : pages[page]}</h1>
    <div class="muted">${icon('clock')} Snapshot · ${date(data)}</div></div>
    <div class="actions">${controls}</div></section><div role="alert"></div>
    ${previous ? `<aside>Changes from ${date(previous)} · ${short(previous)}
    <button data-action="clear">Clear comparison ${icon('close')}</button></aside>` : ''}
    <div id="view"></div><footer>Counts reflect declared claims in the working tree.
    ${source('.x/coverage.md','Evidence guide')} ·
    <a href="${repo}/actions" target="_blank" rel="noopener">CI runs ${icon('external')}</a>
    </footer></main>`
  if (page === 'overview') $('#view').innerHTML = overview()
  else explorer(page, new URLSearchParams(query))
}

function tile(type, name, value, base, note, href) {
  return `<a class="tile" href="${href}"><span class="label">
    <i class="${type}">${icon(type)}</i>${name}</span>
    <strong>${fmt(value)}${delta(value, base)}</strong><span>${note}</span></a>`
}

function overview() {
  const { summary, groups, phases: rows, rules, caseCount, areas } = data
  const covered = groups.both + groups.one
  const base = previous?.groups
  const tiles = [
    tile('cases', 'Conformance cases', caseCount, previous?.caseCount,
      `${data.shards.length} files across ${data.topics.size} topics`, '#cases'),
    tile('check', 'Passing claims', summary.pass, previous?.summary.pass,
      `${percent(summary.pass, total(summary))} of ${fmt(total(summary))} claims`, '#cases?status=pass'),
    tile('clock', 'Pending claims', summary.pending, previous?.summary.pending,
      `Across ${fmt(data.waiting)} cases`, '#cases?status=pending'),
    tile('rules', 'Compiler evidence', covered, base && base.both + base.one,
      `Of ${rules.length} specification rules`, '#rules?group=compiler')
  ].join('')
  const bars = Object.entries(phases).map(([key, label]) => {
    const counts = rows[key], width = percent(counts.pass, total(counts))
    return `<a class="phase" href="#cases?phase=${key}" title="Explore ${label} claims">
      <span>${label}</span><span class="track ${total(counts) ? '' : 'empty'}">
      <span style="width:${total(counts) ? width : 0}"></span></span>
      <b>${width}</b><span>${fmt(counts.pass)}${delta(counts.pass, previous?.phases[key].pass)}</span>
      <span>${fmt(counts.pending)}${delta(counts.pending, previous?.phases[key].pending)}</span></a>`
  }).join('')
  const topics = [...data.topics.values()].sort((a, b) => b.pending - a.pending)
  const peak = topics[0]?.pending || 1
  const table = topics.map(t => `<a class="topic" href="${esc(url('cases', {
    topic: t.key, status: 'pending'
  }))}"><span>${t.key === 'abi' ? 'ABI' : esc(t.key)}</span><span class="track"><span
    style="width:${percent(t.pending, peak)}"></span></span><b>${fmt(t.pending)}
    ${delta(t.pending, previous?.topics.get(t.key)?.pending)}</b>${icon('next')}</a>`).join('')
  return `<section class="tiles">${tiles}</section>
    ${data.tickets.size ? `<a class="issue-summary" href="#issues">${icon('issues')}
      <b>${data.tickets.size} linked issues</b> ${data.issueSummary} ${icon('arrow')}</a>` : ''}
    <div class="grid">
    <section class="panel"><div class="panel-head"><h2>Claims by phase</h2>
      <div class="key"><span class="dot pass">Pass</span><span class="dot pending">Pending</span></div>
    </div><div class="phase labels"><span>Phase</span><span></span><span>Pass rate</span>
      <span>Pass</span><span>Pending</span></div>${bars}</section>
    <section class="panel"><div class="panel-head"><h2>Rule evidence</h2>
      ${link('rules','All rules')}</div>${ring()}
      <p class="hint">${icon('info')} Compiler evidence counts acceptance and rejection separately.</p>
    </section>
    <section class="panel"><div class="panel-head"><h2>Pending by topic</h2>
      ${link('cases','All pending',{status:'pending'})}</div>${table}</section>
    <section class="panel"><div class="panel-head"><h2>Work areas</h2>
      ${link('areas', 'All ' + areas.length + ' areas')}</div>
      <div class="area-links">${areas.map((a, i) => `<a href="#areas?area=${i}">
      ${esc(plain(a.area))}${icon('next')}</a>`).join('')}</div></section></div>`
}

function ring() {
  let start = 0
  const size = data.rules.length
  let segments = '', rows = ''
  for (const [key, label] of Object.entries(evidence)) {
    const n = data.groups[key], fraction = n / size * 100
    if (n) segments += `<circle class="${key}" cx="60" cy="60" r="51" pathLength="100"
      stroke-dasharray="${Math.max(fraction - 0.5, fraction * 0.65)} 100"
      stroke-dashoffset="-${start}"/>`
    start += fraction
    rows += `<a href="#rules?group=${key}"><span class="dot ${key}">${label}</span>
      <b>${n}${delta(n, previous?.groups[key])}</b></a>`
  }
  return `<div class="rule-chart"><div class="donut">
    <svg viewBox="0 0 120 120" aria-hidden="true">${segments}</svg>
    <div><strong>${size}</strong>Rules</div></div><div class="legend">${rows}</div></div>`
}

// The handoff contains inline links and code. Keep raw HTML inert and only
// follow repository links, even when someone opens an untrusted JSON file.
function inline(text) {
  return esc(text.replaceAll('\\|', '|')).replace(
    /\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`/g, (_, label, path, code) => {
      if (code) return `<code>${code}</code>`
      const href = path.startsWith('../') ?
        `${repo}/${path.endsWith('/') ? 'tree' : 'blob'}/${data.revision}/${path.slice(3)}` : path
      if (!href.startsWith(repo + '/')) return label
      return `<a class="external" href="${href}" target="_blank" rel="noopener">${label}</a>`
    })
}

function select(name, label, options, params) {
  const items = Object.entries(options).map(([id, option]) =>
    `<option value="${esc(id)}" ${params.get(name) === id ? 'selected' : ''}>${esc(option)}</option>`)
  return `<select name="${name}" aria-label="${label}"><option value="">${label}</option>
    ${items.join('')}</select>`
}

function issueBadges(kind, target) {
  const numbers = data.links[kind].get(target)
  if (!numbers) return ''
  return `<div class="badges">${[...numbers].map(n =>
    `<a class="tag" href="${url('issues',{q:'#'+n})}"
      title="${esc(data.tickets.get(n).title || 'Linked issue')}">#${n}</a>`).join('')}</div>`
}

function issueRow(ticket) {
  const { number, state, title } = ticket
  const destinations = { case:'cases', source:'cases', rule:'rules', area:'areas' }
  const links = referenceCounts(ticket).map(([kind, label]) => {
    const args = { q:'#' + number }
    if (destinations[kind] === 'cases') args.scope = kind
    return link(destinations[kind], label, args)
  })
  return `<tr><td><a class="external" target="_blank" rel="noopener"
    href="${issueUrl(number)}">#${number} ${icon('external')}</a>
    ${esc(title || references(ticket)[0])}</td>
    <td><span class="tag ${state}">${states[state]}</span></td>
    <td class="targets">${links.join(' ')}</td></tr>`
}

function explorer(page, params) {
  const topics = [...data.topics.keys()].map(k => [k, k === 'abi' ? 'ABI' : k[0].toUpperCase() + k.slice(1)])
  const filters = {
    cases: select('phase', 'All phases', phases, params) +
      select('status', 'Any status', {pass:'Pass', pending:'Pending'}, params) +
      select('topic', 'All topics', Object.fromEntries(topics), params) +
      select('scope', 'All links', {case:'Case links', source:'File links'}, params),
    rules: select('group', 'All evidence', {compiler:'Compiler evidence', ...evidence}, params),
    areas: source('.github/START_HERE.md', 'Handoff notes'),
    issues: select('state', 'Any state', states, params)
  }
  const placeholder = {cases:'ID, file, claim or #issue', rules:'Rule, witness or #issue',
    areas:'Work area or #issue', issues:'Issue number, title or linked item'}
  $('#view').innerHTML = `<section class="panel">
    ${page === 'issues' ? `<div class="issue-note">
      <b>${data.tickets.size} linked issues</b> ${data.issueSummary}
      ${!data.issues?.length ? '<p>Run <code>./x progress --github</code> for titles and states.</p>' : ''}
      <p>Add a line such as <code>RUN.PROG.142 #3114</code> to
      <code>.x/progress/issues.txt</code> and refresh the snapshot.</p></div>` : ''}
    <form class="filters"><label>${icon('search')}<input type="search" name="q"
      aria-label="${placeholder[page]}" placeholder="${placeholder[page]}"
      value="${esc(params.get('q') || '')}"></label>${filters[page]}
      <button type="reset">Reset</button></form><div id="results"></div></section>`
  const form = $('.filters')
  const change = () => {
    const values = new URLSearchParams(new FormData(form))
    for (const [k,v] of [...values]) if (!v) values.delete(k)
    history.replaceState(null, '', '#' + page + (values.size ? '?' + values : ''))
    results(page, values)
  }
  form.oninput = change
  form.onsubmit = e => e.preventDefault()
  form.onreset = e => {
    e.preventDefault()
    for (const control of form.querySelectorAll('input,select')) control.value = ''
    change()
  }
  results(page, params)
}

function results(page, params) {
  const q = (params.get('q') || '').trim().toLowerCase()
  const matches = str => str.toLowerCase().includes(q)
  const phase = params.get('phase'), status = params.get('status'), topic = params.get('topic')
  const group = params.get('group')
  const scope = params.get('scope'), state = params.get('state')
  const number = /^#\d+$/.test(q) ? Number(q.slice(1)) : null
  const related = (kind, target) => {
    const set = data.links[kind].get(target)
    return number === null ? !!set : set?.has(number)
  }
  let rows, heading, format
  if (page === 'cases') {
    rows = [...data.cases.values()].filter(c => {
      if (topic && topic !== c.topic) return false
      if (number === null && !matches(c.id + ' ' + c.path + ' ' + c.detail)) return false
      if ((scope || number !== null) && !(scope !== 'source' && related('case', c.id)) &&
        !(scope !== 'case' && related('source', c.path))) return false
      return Object.entries(c.claims).some(([p,s]) =>
        (!phase || phase === p) && (!status || s === status))
    })
    heading = ['Case', 'Phase claims', 'Source']
    format = c => {
      const tags = Object.entries(c.claims).map(([p,s]) =>
        `<span class="tag ${s}">${phases[p]} · ${s}</span>`).join('')
      return `<tr><td><code>${esc(c.id)}</code>${issueBadges('case',c.id)}</td>
        <td>${tags}<div class="detail">${esc(c.detail)}</div></td>
        <td>${source('lyren/.x/tests/' + c.path, c.path)}${issueBadges('source',c.path)}</td></tr>`
    }
  } else if (page === 'rules') {
    rows = data.rules.filter(r => (!group || group === category(r) ||
      (group === 'compiler' && ['both','one'].includes(category(r)))) &&
      (number === null ? matches([r.id, r.title, r.accepts, r.rejects].join(' '))
        : related('rule', r.id)))
    heading = ['Rule', 'Evidence', 'Accepts', 'Rejects']
    format = r => `<tr><td><code>${esc(r.id)}</code> ${esc(r.title)}${issueBadges('rule',r.id)}</td>
      <td><span class="dot ${category(r)}">${evidence[category(r)]}</span></td>
      <td>${witness(r.accepts)}</td><td>${witness(r.rejects)}</td></tr>`
  } else if (page === 'issues') {
    rows = [...data.tickets.values()].filter(t => (!state || t.state === state) &&
      (/^#?\d+$/.test(q) ? (number ?? Number(q)) === t.number :
        matches([t.title, ...references(t)].join(' '))))
    heading = ['Issue', 'State', 'Linked items']
    format = issueRow
  } else {
    rows = data.areas.filter(a => number === null ? matches([a.area,a.current,a.next].join(' '))
      : related('area', a.area))
    format = a => `<details ${params.get('area') === String(data.areas.indexOf(a)) || q ? 'open' : ''}>
      <summary>${esc(plain(a.area))}${icon('next')}</summary>
      <div class="columns"><div><h3>On main</h3>${inline(a.current)}</div>
      <div><h3>Next steps</h3>${inline(a.next)}</div></div>
      <div class="guide">${inline(a.area)}${issueBadges('area',a.area)}</div></details>`
    const target = data.areas[Number(params.get('area'))]
    if (target && params.has('area') && rows.includes(target)) {
      rows = [target, ...rows.filter(a => a !== target)]
    }
  }
  const count = rows.length, size = 25, pages = Math.ceil(count / size)
  const idx = Math.max(0, Math.min(pages - 1, (Number(params.get('p')) | 0) - 1))
  const from = idx * size, to = Math.min(count, from + size)
  const list = rows.slice(from, to).map(format).join('')
  const pager = `<div class="pagination"><span role="status">${count ?
    fmt(from + 1) + '–' + fmt(to) + ' of ' + fmt(count) : '0'} ${page === 'areas' ? 'areas' : page}</span>
    ${pages > 1 ? `<div><button data-step="-1" ${!idx ? 'disabled' : ''}>Previous</button>
    <button data-step="1" ${to === count ? 'disabled' : ''}>Next</button></div>` : ''}</div>`
  const emptyMessage = '<p class="no-results">No matches. Try another search or reset the filters.</p>'
  $('#results').innerHTML = pager + (!count ? emptyMessage : page === 'areas' ? list :
    `<div class="table-wrap"><table><thead><tr>${heading.map(h => '<th>'+h+'</th>').join('')}
    </tr></thead><tbody>${list}</tbody></table></div>`)
  for (const button of root.querySelectorAll('[data-step]')) {
    button.onclick = () => {
      params.set('p', idx + 1 + Number(button.dataset.step))
      location.hash = page + '?' + params
    }
  }
}

function witness(text) {
  if (!text) return '—'
  const id = text.split(' ')[0]
  if (!data.cases.has(id)) return esc(text)
  return `<a class="external" href="${esc(url('cases',{q:id}))}">${esc(text)}</a>`
}

function errorMessage(err) {
  if (!data) {
    root.innerHTML = `<main class="wrap welcome"><h1>${logo} Lyren progress</h1>
      <p>Open a snapshot created with <code>./x progress</code>.</p>
      <button data-action="open">${icon('open')} Open JSON</button><p role="alert"></p></main>`
  }
  $('[role="alert"]').textContent = err?.message || ''
}

function openFile(compare) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = async () => {
    try {
      const snapshot = readSnapshot(await input.files[0].text())
      if (compare) previous = snapshot
      else { data = snapshot; previous = null }
      if (location.hash !== '#overview') location.hash = 'overview'
      else render()
    } catch (err) { errorMessage(err) }
  }
  input.click()
}

root.addEventListener('click', event => {
  const action = event.target.closest('[data-action]')?.dataset.action
  if (action === 'open' || action === 'compare') openFile(action === 'compare')
  if (action === 'clear') { previous = null; render() }
  if (action === 'download') {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([data.json], {type: 'application/json'}))
    a.download = 'progress-' + short(data) + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
})

window.addEventListener('hashchange', () => {
  if (data) { render(); window.scrollTo(0, 0) }
})

async function start() {
  try {
    const saved = document.getElementById('snapshot')
    if (saved) data = readSnapshot(saved.textContent)
    else if (location.protocol === 'file:') return errorMessage()
    else {
      const response = await fetch('progress.json', { cache: 'no-store' })
      if (!response.ok) throw new Error('Could not load progress.json.')
      data = readSnapshot(await response.text())
    }
    render()
  } catch (err) { errorMessage(err) }
}
start()
