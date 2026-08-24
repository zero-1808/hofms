const fs = require('fs')
const path = require('path')

function readFileSyncSafe(p) {
  try {
    return fs.readFileSync(p, 'utf8')
  } catch (e) {
    return null
  }
}

function embedCss(html, outDir) {
  return html.replace(/<link[^>]*href=["']([^"']+)["'][^>]*>/gi, (m, href) => {
    if (/^https?:\/\//i.test(href) || href.startsWith('//')) return m
    const file = path.resolve(outDir, href.replace(/^\//, ''))
    const css = readFileSyncSafe(file)
    if (css === null) return m
    return `<style>\n${css}\n</style>`
  })
}

function embedScripts(html, outDir) {
  return html.replace(/<script[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi, (m, src) => {
    if (/^https?:\/\//i.test(src) || src.startsWith('//')) return m
    const file = path.resolve(outDir, src.replace(/^\//, ''))
    const js = readFileSyncSafe(file)
    if (js === null) return m
    return `<script>\n${js}\n</script>`
  })
}

function embedImages(html, outDir) {
  return html.replace(/(src=|url\()["']?([^"')]+)["']?/gi, (m, p1, src) => {
    if (/^data:/i.test(src) || /^https?:\/\//i.test(src) || src.startsWith('//')) return m
    const file = path.resolve(outDir, src.replace(/^\//, ''))
    if (!fs.existsSync(file)) return m
    const ext = path.extname(file).slice(1).toLowerCase()
    const mime = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      webp: 'image/webp',
      svg: 'image/svg+xml',
      ico: 'image/x-icon'
    }[ext] || 'application/octet-stream'
    const data = fs.readFileSync(file)
    const b64 = data.toString('base64')
    const uri = `data:${mime};base64,${b64}`
    if (p1 === 'src=') return `src="${uri}"`
    return `url('${uri}')`
  })
}

async function inlineHtml(srcHtml, destHtml) {
  const outDir = path.dirname(srcHtml)
  let html = readFileSyncSafe(srcHtml)
  if (html === null) throw new Error('Source HTML not found: ' + srcHtml)
  html = embedCss(html, outDir)
  html = embedScripts(html, outDir)
  html = embedImages(html, outDir)
  fs.mkdirSync(path.dirname(destHtml), { recursive: true })
  fs.writeFileSync(destHtml, html, 'utf8')
}

if (require.main === module) {
  const src = process.argv[2]
  const dest = process.argv[3]
  if (!src || !dest) {
    console.error('Usage: node tools/inline-web.js <src/out/index.html> <dest/mobile/web/index.html>')
    process.exit(2)
  }
  inlineHtml(src, dest).then(() => console.log('Wrote', dest)).catch((err) => {
    console.error(err)
    process.exit(1)
  })
}
