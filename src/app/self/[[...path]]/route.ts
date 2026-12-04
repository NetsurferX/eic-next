import { PREFIX, UPSTREAM, TEXT_TYPES, rewriteLocation, rewriteText } from '@/lib/selfProxy'

export const dynamic = 'force-dynamic'

// eic-self servit de pe domeniul nostru (vezi src/lib/selfProxy.ts).
async function proxy(req: Request): Promise<Response> {
  const url = new URL(req.url)
  const rest = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) || '/' : url.pathname

  const headers = new Headers()
  for (const h of ['accept', 'accept-language', 'content-type', 'range', 'rsc', 'next-router-state-tree', 'next-url', 'next-router-prefetch']) {
    const v = req.headers.get(h)
    if (v) headers.set(h, v)
  }
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
  const up = await fetch(UPSTREAM + rest + url.search, {
    method: req.method,
    headers,
    body: hasBody ? await req.arrayBuffer() : undefined,
    redirect: 'manual',
  })

  const out = new Headers()
  for (const h of ['content-type', 'cache-control', 'etag', 'vary', 'accept-ranges', 'content-range']) {
    const v = up.headers.get(h)
    if (v) out.set(h, v)
  }
  const loc = up.headers.get('location')
  if (loc) out.set('location', rewriteLocation(loc))

  const type = up.headers.get('content-type') ?? ''
  if (TEXT_TYPES.test(type) && up.status !== 304) {
    const text = rewriteText(await up.text(), /text\/html/i.test(type))
    return new Response(text, { status: up.status, headers: out })
  }
  return new Response(up.body, { status: up.status, headers: out })
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as DELETE, proxy as HEAD }
