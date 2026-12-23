import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { discover, discoverMobile } from './discovery.ts'
import examples from './examples.json' with { type: 'json' }

const [desk, agent] = examples
const target = ({ origin, product, installation }) => ({ origin, product, installation })
const pairing = (docs) =>
  Object.fromEntries(docs.map(({ product, origin, installation }) => [product, { origin, installation }]))
const response = (document) => ({ origin: document.origin, redirected: false, document })
const signal = new AbortController().signal

test('a first visit shows the claimed identity for review and exposes only a known read', async () => {
  const document = {
    ...desk,
    clients: { mobile: { 'answers.read': 1, 'work.approve': 1 } },
    other: 'untrusted',
  }
  const result = await discover(
    { origin: desk.origin, product: desk.product },
    'mobile',
    async () => response(document),
    signal,
  )
  assert.deepEqual(result, { state: 'review', identity: target(desk), advertisedRead: 'answers.read' })
})

test('no connection, either host or both contact exactly the selected products', async () => {
  for (const selected of [[], [desk], [agent], [desk, agent]]) {
    const calls = []
    const transport = async (origin, product) => {
      calls.push([origin, product])
      return response(examples.find((doc) => doc.product === product))
    }
    const probes = discoverMobile(pairing(selected), transport, signal)
    const results = await Promise.all(Object.values(probes))
    assert.deepEqual(
      calls,
      selected.map((doc) => [doc.origin, doc.product]),
    )
    assert.deepEqual(
      results.map((result) => result.identity),
      selected.map(target),
    )
  }
})

test('a slow host is independent, and a late response after switching hosts is discarded', async () => {
  const controller = new AbortController()
  const { promise, resolve } = Promise.withResolvers()
  const probes = discoverMobile(
    pairing(examples),
    async (_, product) => (product === desk.product ? promise : response(agent)),
    controller.signal,
  )
  const other = await probes.grokptah
  assert.equal(other.advertisedRead, 'runs.read')
  controller.abort()
  resolve(response(desk))
  assert.deepEqual(await probes.contextdesk, { state: 'cancelled' })
})

test('reject noncanonical, insecure or credential-bearing addresses before probing', async () => {
  let calls = 0
  for (const origin of [
    'http://notes.example',
    'https://user@notes.example',
    'https://notes.example/other',
    'https://notes.example?x',
    'bad',
  ]) {
    const result = await discover(
      { ...target(desk), origin },
      'desktop',
      async () => {
        calls++
        return response(desk)
      },
      signal,
    )
    assert.deepEqual(result, { state: 'invalid-origin' })
  }
  assert.equal(calls, 0)
})

test('bind origin, product and installation even if IDs collide and reject redirects', async () => {
  for (const reply of [
    { ...response(desk), redirected: true },
    { ...response(desk), origin: agent.origin },
    { ...response(desk), document: { ...desk, origin: agent.origin } },
    response({ ...desk, product: agent.product }),
    response({ ...desk, installation: 'replacement' }),
  ]) {
    assert.deepEqual(await discover(target(desk), 'web', async () => reply, signal), { state: 'wrong-host' })
  }
})

test('version skew, unsupported clients, malformed data and offline return no read', async () => {
  const request = (document, client = 'desktop') =>
    discover(target(desk), client, async () => ({ ...response(desk), document }), signal)
  for (const doc of [
    { ...desk, version: 2 },
    { ...desk, clients: { desktop: { 'answers.read': 2 } } },
    { ...desk, clients: { desktop: { 'runs.read': 1 } } },
  ]) {
    assert.deepEqual(await request(doc), { state: 'incompatible' })
  }
  assert.deepEqual(await discover(target(agent), 'web', async () => response(agent), signal), {
    state: 'incompatible',
  })
  assert.deepEqual(await request(null), { state: 'malformed' })
  assert.deepEqual(await request({ ...desk, installation: '' }), { state: 'malformed' })
  assert.deepEqual(
    await discover(
      target(desk),
      'mobile',
      async () => {
        throw Error('untrusted')
      },
      signal,
    ),
    { state: 'offline' },
  )
})
