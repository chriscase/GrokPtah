// Import a reviewed Git revision explicitly. A normal checkout only needs --check.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const manifest = resolve(base, 'snapshot.json')
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const [action, source, rev] = process.argv.slice(2)
function output(name) {
  const file = resolve(base, name)
  assert.ok(dirname(file) === base || file.startsWith(base + '/') || file.startsWith(base + '\\'))
  return file
}
if (action === '--check') {
  const snapshot = JSON.parse(readFileSync(manifest, 'utf8'))
  for (const [name, digest] of Object.entries(snapshot.files)) {
    assert.equal(hash(readFileSync(output(name))), digest, 'Changed design reference ' + name)
  }
  console.log(
    'Verified ' + Object.keys(snapshot.files).length + ' local files from ContextDesk ' + snapshot.commit,
  )
} else if (action === '--from' && source && /^[a-f0-9]{40}$/.test(rev)) {
  const git = (...args) => execFileSync('git', ['-C', source, ...args])
  const tree = git('ls-tree', '--name-only', '-r', rev, '--', 'storybook')
    .toString()
    .trim()
    .split('\n')
    .map((s) => s.slice('storybook/'.length))
  const read = (name) => git('show', rev + ':storybook/' + name)
  const root = 'https://github.com/chriscase/ContextDesk/blob/' + rev + '/storybook/'
  const snapshot = { commit: rev, source: root + 'HANDOFF.md', files: {} }
  function write(name, bytes) {
    const file = output(name)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, bytes)
    snapshot.files[name] = hash(bytes)
  }
  function linkSource(text) {
    return text
      .replaceAll('](../src/previews/', '](../references/dark/')
      .replaceAll('](../src)', '](' + root.replace('/blob/', '/tree/') + 'src)')
      .replaceAll('](../src/', '](' + root + 'src/')
      .replaceAll('](../tests/', '](' + root + 'tests/')
      .replaceAll('](extract.mjs)', '](' + root + 'art/extract.mjs)')
  }
  const screens = JSON.parse(read('references/screens.json')).filter(
    (s) => s.chapter === 'GrokPtah' || s.chapter === 'Mobile',
  )
  assert.ok(screens.length)
  const wanted = new Set(screens.flatMap((s) => ['references/' + s.dark, 'references/' + s.light]))
  for (const name of tree) {
    if (
      wanted.has(name) ||
      name.startsWith('design/') ||
      name.startsWith('contracts/') ||
      name === 'scripts/tokens.mjs' ||
      /^plan\/(01|04|05)-.+\.md$/.test(name) ||
      (name.startsWith('art/') && name !== 'art/extract.mjs') ||
      ['specs/grokptah.md', 'specs/mobile.md'].includes(name)
    ) {
      const data = read(name)
      write(name, name.endsWith('.md') ? linkSource(data.toString()) : data)
    }
  }
  for (const path of wanted) assert.ok(snapshot.files[path], path)
  write('references/screens.json', JSON.stringify(screens, null, 2) + '\n')
  const sections = read('references/README.md').toString().split(/^## /m)
  const selected = sections.filter((s) => /^(GrokPtah|Mobile)\n/.test(s)).map((s) => '## ' + s)
  assert.equal(selected.length, 2)
  const table = (sections[0] + selected.join(''))
    .replace('](../HANDOFF.md)', '](../README.md)')
    .replace(/\]\(\.\.\/plan\/(02|03)-/g, '](' + root + 'plan/$1-')
  write('references/README.md', table.trimEnd() + '\n')
  writeFileSync(manifest, JSON.stringify(snapshot, null, 2) + '\n')
  console.log(
    'Imported ' + screens.length + ' studies. Review the diff and regenerate the local desktop tokens.',
  )
} else {
  throw Error('Expected --check or --from <local ContextDesk checkout> <full commit SHA>')
}
