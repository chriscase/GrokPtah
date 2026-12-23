import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const read = (path) => readFileSync(path, 'utf8')
const root = resolve(process.env.STUDIO_ROOT || fileURLToPath(new URL('../../', import.meta.url)))
const generate = (option) =>
  execFileSync(process.execPath, [fileURLToPath(new URL('../scripts/tokens.mjs', import.meta.url)), option], {
    encoding: 'utf8',
  })
const table = JSON.parse(generate('--json'))
const specification = JSON.parse(read(new URL('./tokens.json', import.meta.url)))
const directory = resolve(root, 'desktop/src/styles')
const css = read(resolve(directory, 'studio-tokens.css'))

function declarations(sheet) {
  return Object.fromEntries(
    Array.from(sheet.matchAll(/--([\w-]+):\s*([^;]+);/g), ([, token, value]) => [token, value]),
  )
}

function luminance(hex) {
  assert.match(hex, /^#[a-f\d]{6}$/i)
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((value) => parseInt(value, 16) / 255)
  const [r, g, b] = channels.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function checkContrast(colors) {
  function pair(foreground, background) {
    const a = luminance(colors[foreground])
    const b = luminance(colors[background])
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    assert.ok(ratio >= 4.5, foreground + ' on ' + background + ' has contrast ' + ratio)
  }
  for (const bg of ['bg', 'panel', 'raised', 'sidebar']) {
    for (const fg of ['text', 'muted', 'dim', 'accent', 'red', 'amber', 'green', 'blue']) pair(fg, bg)
  }
  pair('text', 'hover')
  pair('muted', 'hover')
  pair('on-primary', 'primary')
}

test('desktop CSS matches the versioned source and is scoped to its product', () => {
  generate('--check')
  assert.equal(table.version, specification.version)
  assert.match(table.version, /^\d+\.\d+\.\d+$/)
  for (const [, selector] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) {
    if (selector.trim().startsWith('@media')) continue
    for (const branch of selector.trim().split(','))
      assert.ok(branch.trim().endsWith('.studio-' + table.product))
  }
  assert.ok(Object.keys(declarations(css)).every((name) => name.startsWith('studio-')))
  assert.ok(table.target.touch >= 44)
  assert.equal(table.motion.reduced, 0)
  assert.match(css, /any-pointer: coarse/)
  assert.match(css, /prefers-reduced-motion: reduce/)
})

for (const mode of ['dark', 'light']) {
  test(mode + ' applies product colors with shared defaults and accessible text', () => {
    const colors = table.colors[mode]
    const overrides = specification.products[table.product][mode] ?? {}
    assert.equal(overrides.muted, undefined)
    assert.equal(colors.muted, specification.base[mode].muted)
    assert.deepEqual(colors, { ...specification.base[mode], ...overrides })
    const block = declarations(css.split('}')[mode === 'dark' ? 0 : 1])
    for (const [name, value] of Object.entries(colors)) assert.equal(block['studio-' + name], value, name)
    checkContrast(colors)
  })
}

if (table.product === 'desk') {
  test('both products track their Storybook palettes', () => {
    const sheet = (name) => read(resolve(root, 'storybook/src/styles', name + '.css')).split('}')
    const desk = sheet('tokens').filter((block) => block.includes('--bg:'))
    const ptah = sheet('ptah')
    for (const [index, mode] of ['dark', 'light'].entries()) {
      const base = declarations(desk[index])
      const tinted = declarations(ptah[index])
      for (const [name, value] of Object.entries(specification.base[mode])) {
        if (name !== 'on-primary')
          assert.equal(base[name] === '#fff' ? '#ffffff' : base[name], value, mode + ' ' + name)
      }
      for (const [name, value] of Object.entries(specification.products.ptah[mode])) {
        assert.equal(tinted[name] === '#fff' ? '#ffffff' : tinted[name], value, mode + ' ptah ' + name)
      }
    }
  })
  test('all optional skins use existing host aliases and keep readable foregrounds', () => {
    const skins = specification.products.desk.skins
    const files = readdirSync(resolve(directory, 'themes')).filter((file) => file.endsWith('.css'))
    assert.deepEqual(files.sort(), ['dark', 'light', ...Object.keys(skins)].map((id) => id + '.css').sort())
    const aliases = declarations(css.split('}')[2])
    for (const [id, mode] of Object.entries(skins)) {
      assert.ok(css.includes('html[data-theme="' + id + '"] .studio-desk'))
      const theme = read(resolve(directory, 'themes', id + '.css'))
      assert.ok(theme.includes('color-scheme: ' + mode))
      const values = declarations(theme)
      const colors = {}
      for (const [token, reference] of Object.entries(aliases)) {
        const target = reference.match(/^var\(--([\w-]+)\)$/)[1]
        assert.ok(values[target], id + ' missing ' + target)
        colors[token.slice('studio-'.length)] = values[target]
      }
      checkContrast(colors)
    }
  })
}
