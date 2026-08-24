const fs = require('fs')
const path = require('path')
const { spawn } = require('child_process')

const rootDir = path.resolve(__dirname, '..')
const outDir = path.join(rootDir, 'out')
const sourceHtml = path.join(outDir, 'index.html')
const destHtml = path.join(rootDir, 'mobile', 'web', 'index.html')
const generatedWebBundle = path.join(rootDir, 'mobile', 'src', 'generated', 'web-bundle.ts')
const nextBin = require.resolve('next/dist/bin/next')

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: 'inherit',
      shell: false,
      env: process.env,
    })

    child.on('error', reject)
    child.on('exit', (code, signal) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(new Error(`Command failed: ${command} ${args.join(' ')}${signal ? ` (signal ${signal})` : ''}`))
    })
  })
}

function startServer(command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    env: process.env,
  })
  return child
}

function waitForReady(url, timeoutMs = 120000) {
  const startedAt = Date.now()
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const response = await fetch(url)
        if (response.ok) {
          resolve()
          return
        }
      } catch {
        // Retry until timeout.
      }
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(`Timed out waiting for ${url}`))
        return
      }
      setTimeout(attempt, 1000)
    }
    void attempt()
  })
}

function collectStrings(value, results = new Set()) {
  if (typeof value === 'string') {
    if (value.startsWith('/')) results.add(value)
    return results
  }

  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, results)
    return results
  }

  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) collectStrings(item, results)
  }

  return results
}

function normalizeAssetPath(assetPath) {
  const parsed = new URL(assetPath, 'http://127.0.0.1')
  return parsed.pathname + parsed.search
}

async function downloadAsset(baseUrl, assetPath) {
  const url = `${baseUrl}${assetPath}`
  const targetPath = path.join(outDir, assetPath.replace(/^\//, ''))
  await fs.promises.mkdir(path.dirname(targetPath), { recursive: true })
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Failed to fetch ${assetPath}: ${response.status} ${response.statusText}`)
  }
  const buffer = Buffer.from(await response.arrayBuffer())
  await fs.promises.writeFile(targetPath, buffer)
}

async function main() {
  await run(process.execPath, [nextBin, 'build'], rootDir)

  const port = 4010
  const baseUrl = `http://127.0.0.1:${port}`
  const server = startServer(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)], rootDir)

  let serverReady = false
  try {
    await waitForReady(`${baseUrl}/`)
    serverReady = true

    await fs.promises.rm(outDir, { recursive: true, force: true })
    await fs.promises.mkdir(outDir, { recursive: true })

    const htmlResponse = await fetch(`${baseUrl}/`)
    if (!htmlResponse.ok) {
      throw new Error(`Failed to fetch ${baseUrl}/: ${htmlResponse.status} ${htmlResponse.statusText}`)
    }

    const html = await htmlResponse.text()
    await fs.promises.writeFile(sourceHtml, html, 'utf8')

    const assetPaths = new Set()
    const htmlAssetPattern = /(?:src|href)=(["'])([^"']+)\1/gi
    let match
    while ((match = htmlAssetPattern.exec(html))) {
      const asset = match[2]
      if (asset.startsWith('http://') || asset.startsWith('https://') || asset.startsWith('data:') || asset.startsWith('//')) {
        continue
      }
      assetPaths.add(normalizeAssetPath(asset))
    }

    for (const manifestName of ['build-manifest.json', 'app-build-manifest.json']) {
      const manifestPath = path.join(rootDir, '.next', manifestName)
      if (!fs.existsSync(manifestPath)) continue
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
      for (const asset of collectStrings(manifest)) {
        if (asset.startsWith('http://') || asset.startsWith('https://') || asset.startsWith('data:') || asset.startsWith('//')) {
          continue
        }
        assetPaths.add(normalizeAssetPath(asset.startsWith('/') ? asset : `/${asset}`))
      }
    }

    for (const assetPath of Array.from(assetPaths).sort()) {
      await downloadAsset(baseUrl, assetPath)
    }

    await run(process.execPath, [path.join(rootDir, 'tools', 'inline-web.js'), sourceHtml, destHtml], rootDir)

    const bundleSource = await fs.promises.readFile(destHtml, 'utf8')
    const bundleTs = `export const WEB_INDEX_HTML = ${JSON.stringify(bundleSource)}\n`
    await fs.promises.mkdir(path.dirname(generatedWebBundle), { recursive: true })
    await fs.promises.writeFile(generatedWebBundle, bundleTs, 'utf8')
    console.log(`Wrote ${destHtml}`)
    console.log(`Wrote ${generatedWebBundle}`)
  } finally {
    if (serverReady) {
      server.kill('SIGTERM')
    }
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
