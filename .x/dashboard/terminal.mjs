// The terminal host translates a validated snapshot and key presses for tui.lyr.
// No HTML, package dependencies or network access.
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { emitKeypressEvents } from 'node:readline'
import { stdin, stdout } from 'node:process'
import model from './snapshot.js'

const { readSnapshot, phases, category, evidence, states, issueUrl, plain,
  references, referenceCounts, fmt, percent, total } = model
const clean = s => String(s).replace(/[\p{Cc}\p{Cf}]/gu, ' ')
const field = (s, width) => clean(s).padEnd(width)
const names = numbers => [...numbers || []].map(n => '#' + n).join(' ')

function overview(d) {
  const rows = []
  const add = (label, value, jump) => rows.push([field(label, 19) + value, jump])
  add('Conformance cases', `${fmt(d.caseCount)} cases in ${d.shards.length} files`, '2')
  add('Pending claims', `${fmt(d.claims.pending)} across ${fmt(d.waiting)} cases`, '2@pending')
  add('Passing claims', `${fmt(d.claims.pass)} / ${fmt(total(d.claims))} recorded`, '2@pass')
  for (const [key, label] of Object.entries(phases)) {
    const row = d.phases[key]
    const n = total(row) ? Math.round(row.pass * 16 / total(row)) : 0
    const bar = '[' + '='.repeat(n) + ' '.repeat(16 - n) + '] '
    add(label, bar + field(percent(row.pass, total(row)), 8)
      + field(fmt(row.pass), 6) + 'pass   ' + fmt(row.pending) + ' pending', '2@' + key)
  }
  for (const [key, label] of Object.entries(evidence)) {
    add(label, `${d.groups[key]} / ${d.rules.length} rules`, '3@' + key)
  }
  add('Work areas', `${d.areas.length} areas with next steps`, '4')
  add('Linked issues', `${d.tickets.size}   ${d.issueSummary}`, '5')
  return rows
}

// Rows are page, destination with optional query, exact tags, label and detail.
// No user text can introduce a field, row or terminal control sequence.
function encode(d, heading, summary) {
  const lines = [heading]
  const add = (page, label, detail = '', tags = '', jump = '0') =>
    lines.push(`${page}${clean(jump)}\t${tags.trim()}\t${clean(label)}\t${clean(detail)}`)
  for (const [label, jump] of summary) add(1, label, '', '', jump)
  for (const c of d.cases.values()) {
    const direct = names(d.links.case.get(c.id))
    const files = names(d.links.source.get(c.path))
    const source = c.path + (files ? '  File issues ' + files : '')
    const claims = new Set([...Object.keys(c.claims), ...Object.values(c.claims)])
    const tags = [direct, files.replaceAll('#','%'), ...[...claims].map(s => '@' + s)]
    add(2, field(c.id, 24) + (direct && direct + '  ') + c.detail, source, tags.join(' '))
  }
  for (const rule of d.rules) {
    const ids = names(d.links.rule.get(rule.id))
    add(3, rule.id + '   ' + field(evidence[category(rule)], 15) + rule.title,
      `${ids}  Accepts  ${rule.accepts || '-'}    Rejects  ${rule.rejects || '-'}`.trim(),
      ids + ' @' + category(rule))
  }
  for (const area of d.areas) {
    const ids = names(d.links.area.get(area.area))
    add(4, plain(area.area) + '   ' + ids,
      'Next  ' + plain(area.next) + '    On main  ' + plain(area.current), ids)
  }
  for (const t of d.tickets.values()) {
    const id = '#' + t.number
    const counts = referenceCounts(t).map(([, label]) => label).join('   ')
    add(5, field(id, 8) + field(states[t.state], 13) + (t.title || references(t)[0]),
      issueUrl(t.number) + '   ' + counts, id, '6' + id)
  }
  // An issue about a file gets one file row, irrespective of its case count.
  for (const [path, numbers] of d.links.source) {
    add(6, 'File   ' + path, names(numbers), names(numbers), '2' + path)
  }
  return Buffer.from(lines.join('\n') + '\n')
}

const keys = { up:1, down:2, left:4, right:5, pageup:6, pagedown:7, backspace:8,
  tab:9, return:13, escape:27, home:11, end:12 }

async function display(program, data) {
  const child = spawn(program, { stdio:['pipe', 'inherit', 'inherit'] })
  const send = key => {
    const event = Buffer.alloc(12)
    event.writeUInt32LE(key)
    event.writeUInt32LE(stdout.columns || 80, 4)
    event.writeUInt32LE(stdout.rows || 24, 8)
    child.stdin.write(event)
  }
  const resize = () => send(0)
  const press = (s, key) => {
    if (key.ctrl && ['c','d'].includes(key.name)) send(3)
    else if (Object.hasOwn(keys, key.name)) send(keys[key.name])
    else if (s && /^[ -~]$/.test(s)) send(s.charCodeAt(0))
  }
  const length = Buffer.alloc(4)
  length.writeUInt32LE(data.length)
  child.stdin.on('error', e => { if (e.code !== 'EPIPE') throw e })
  child.stdin.write(length)
  child.stdin.write(data)
  resize()
  stdout.on('resize', resize)
  stdin.on('keypress', press)
  const end = () => child.stdin.end()
  stdin.on('end', end)
  try {
    return await new Promise((resolve, reject) => {
      child.on('error', reject)
      child.on('exit', code => resolve(code ?? 1))
    })
  } finally {
    stdout.off('resize', resize)
    stdin.off('keypress', press)
    stdin.off('end', end)
  }
}

const [, , file, program] = process.argv
const live = program && stdin.isTTY && stdout.isTTY && process.env.TERM !== 'dumb'
let active = false
function restore() {
  if (!active) return
  active = false
  stdin.setRawMode(false)
  stdin.pause()
  stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l')
}

try {
  do {
    const d = readSnapshot(readFileSync(file, 'utf8'))
    const heading = `Lyren   ${d.revision.slice(0,9)}   ${clean(d.generatedAt)}   Recorded claims`
    const summary = overview(d)
    if (!live) {
      console.log(heading + '\n' + summary.map(([text]) => text).join('\n'))
      break
    }
    if (!active) {
      emitKeypressEvents(stdin)
      stdin.setRawMode(true)
      active = true
      process.on('exit', restore)
      for (const signal of ['SIGINT','SIGTERM','SIGHUP']) process.on(signal, () => process.exit(1))
      stdout.write('\x1b[?1049h\x1b[?25l')
    }
    const status = await display(program, encode(d, heading, summary))
    if (status !== 42) {
      process.exitCode = status
      break
    }
  } while (true)
} catch (error) {
  restore()
  console.error('Cannot open progress snapshot. ' + clean(error.message))
  process.exitCode = 1
} finally {
  restore()
}
