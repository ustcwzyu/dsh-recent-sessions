import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { Config } from '../index.js'
import { limitOf } from '../src/model.js'

const file = name => new URL('../' + name, import.meta.url)
const text = name => readFileSync(file(name), 'utf8')
const manifest = JSON.parse(text('package.json'))

test('host schema agrees with the client on the default and bounds', () => {
  assert.equal(Config({}).defaultLimit.get(), limitOf(undefined))
  for (const n of [1, 5, 20]) assert.equal(Config({ defaultLimit: n }).defaultLimit.get(), n)
  for (const defaultLimit of [0, 21, 1.5, '10']) assert.throws(() => Config({ defaultLimit }))
})

test('declares the verified DSH prereleases and keeps official packages as peers', () => {
  assert.equal(manifest.engines.dsh, '0.3.0-rc.4 || 0.3.0-rc.5 || 0.4.0-rc.1')
  assert.equal(manifest.dependencies, undefined)
  assert.match(manifest.peerDependencies['@deepseek-ai/schemastery'], /^\^3\.20/)
  assert.equal(manifest.devDependencies['@deepseek-ai/schemastery'], '3.20.1')
})

test('installed client registers the same package as the patch without boot side effects', () => {
  const registrations = []
  runInNewContext(text(manifest.exports['./client']), {
    window: { __ModuleLoader__: { load: x => registrations.push(x) } },
  })
  assert.equal(registrations.length, 1)
  assert.equal(registrations[0].id, manifest.name)
  assert.equal(typeof registrations[0].factory, 'function')
  assert.ok(text(manifest.dsh.bundle.patch).includes(`name: ${manifest.name}\n`))
  assert.equal(manifest.private, undefined)
})

test('localized metadata and a small self-contained icon are exported', () => {
  for (const lang of ['zh', 'en']) {
    const { meta } = JSON.parse(text(manifest.exports['./locale/*.json'].replace('*', lang)))
    assert.ok(meta.title && meta.description.includes('1–20'))
  }
  const icon = manifest.exports['./icon']
  assert.ok(statSync(file(icon)).size < 256 * 1024)
  assert.match(text(icon), /viewBox="0 0 36 36"/)
  assert.doesNotMatch(text(icon), /<script|href=|<foreignObject/i)
})
