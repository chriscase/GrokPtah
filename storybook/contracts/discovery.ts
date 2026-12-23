// Proposed, offline discovery contract. A compatible read is a UI hint, never a grant.
const reads = { contextdesk: 'answers.read', grokptah: 'runs.read' } as const
type Product = keyof typeof reads
type Client = 'desktop' | 'web' | 'mobile'
export type Target = {
  product: Product
  origin: string
  installation?: string // absent only on a first visit
}

type Reply = { origin: string; redirected: boolean; document: unknown }
type Transport = (origin: string, product: Product, signal: AbortSignal) => Promise<Reply>
type Pairing = Partial<Record<Product, Omit<Target, 'product'>>>
type Failure = 'invalid-origin' | 'offline' | 'cancelled' | 'wrong-host' | 'incompatible' | 'malformed'
export type Discovery =
  | { state: Failure }
  | { state: 'review'; identity: Required<Target>; advertisedRead: (typeof reads)[Product] }

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function canonicalHttps(origin: string) {
  try {
    const url = new URL(origin)
    return url.protocol === 'https:' && url.origin === origin
  } catch {
    return false
  }
}

/** Return separate probes so one unavailable service cannot hold up the other. */
export function discoverMobile(pairing: Pairing, read: Transport, signal: AbortSignal) {
  const probes: Partial<Record<Product, Promise<Discovery>>> = {}
  for (const product of ['contextdesk', 'grokptah'] as const) {
    const selected = pairing[product]
    if (selected) probes[product] = discover({ ...selected, product }, 'mobile', read, signal)
  }
  return probes
}

export async function discover(
  { product, origin, installation }: Target,
  client: Client,
  read: Transport,
  signal: AbortSignal,
): Promise<Discovery> {
  if (signal.aborted) return { state: 'cancelled' }
  if (!canonicalHttps(origin)) return { state: 'invalid-origin' }

  let reply: Reply
  try {
    reply = await read(origin, product, signal)
  } catch {
    return { state: signal.aborted ? 'cancelled' : 'offline' }
  }
  if (signal.aborted) return { state: 'cancelled' }
  if (reply.redirected !== false || reply.origin !== origin) return { state: 'wrong-host' }
  const doc = reply.document
  if (!record(doc)) return { state: 'malformed' }
  if (doc.version !== 1) return { state: 'incompatible' }
  if (typeof doc.installation !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(doc.installation)) {
    return { state: 'malformed' }
  }
  if (
    doc.origin !== origin ||
    doc.product !== product ||
    (installation !== undefined && doc.installation !== installation)
  ) {
    return { state: 'wrong-host' }
  }
  const advertisedRead = reads[product]
  if (!record(doc.clients) || !Object.hasOwn(doc.clients, client)) return { state: 'incompatible' }
  const capabilities = doc.clients[client]
  if (!record(capabilities) || capabilities[advertisedRead] !== 1) return { state: 'incompatible' }
  return { state: 'review', identity: { product, origin, installation: doc.installation }, advertisedRead }
}
