// 放在 functions/post/[slug].js。普通浏览器仍使用站点原有 HTML。
function prefersMarkdown(accept) {
  const weights = { 'text/markdown': 0, 'text/html': 0 }
  for (const part of accept.toLowerCase().split(',')) {
    const [mime, ...params] = part
      .trim()
      .split(';')
      .map((v) => v.trim())
    if (!Object.hasOwn(weights, mime)) continue
    const q = params.find((s) => /^q\s*=/.test(s))
    const value = q ? Number(q.split('=')[1]) : 1
    if (Number.isFinite(value) && value >= 0 && value <= 1)
      weights[mime] = Math.max(weights[mime], value)
  }
  return weights['text/markdown'] > weights['text/html']
}

export async function onRequest({ request, params, env, next }) {
  if (!['GET', 'HEAD'].includes(request.method)) return next()
  const slug = params.slug
  if (!/^[a-z0-9_-]+$/i.test(slug)) return next()
  const wantMD = prefersMarkdown(request.headers.get('accept') || '')
  const target = '/agent-md/' + slug + '.md'
  const canonical = 'https://loria.are.ink/post/' + slug + '/'
  let result
  if (wantMD) {
    const url = new URL(target, request.url)
    const md = await env.ASSETS.fetch(
      new Request(url, { method: request.method, redirect: 'manual' }),
    )
    if (
      md.status === 200 &&
      /^(text\/markdown|text\/plain|application\/octet-stream)\b/i.test(
        md.headers.get('content-type') || '',
      )
    )
      result = md
  }
  const isMD = Boolean(result)
  if (!result) result = await next()
  const headers = new Headers(result.headers)
  const vary = headers.get('vary') || ''
  if (!/(^|,\s*)(accept|\*)(,|$)/i.test(vary)) headers.append('Vary', 'Accept')
  // 若 CDN 不按 Accept 区分缓存，避免相同 URL 串用 HTML 和 Markdown。
  headers.set('Cache-Control', 'private, no-store')
  if (isMD) {
    headers.set('Content-Type', 'text/markdown; charset=utf-8')
    headers.set('X-Content-Type-Options', 'nosniff')
    headers.set('X-Robots-Tag', 'noindex')
    headers.set('Content-Location', target)
  }
  if (result.ok) {
    const links = [
      '</llms.txt>; rel="describedby"',
      '</.well-known/search>; rel="search"; type="text/markdown"',
      '</openapi.json>; rel="service-desc"; type="application/json"',
      '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
    ]
    if (isMD) links.push('<' + canonical + '>; rel="canonical"')
    for (const link of links)
      if (!(headers.get('Link') || '').includes(link))
        headers.append('Link', link)
  }
  return new Response(request.method === 'HEAD' ? null : result.body, {
    status: result.status,
    headers,
  })
}
