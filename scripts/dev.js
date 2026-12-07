import { spawn } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { createConnection } from 'node:net'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
let api
let web
let ownsApi = false
let stopping = false
let apiStartError

function stop(signal) {
  if (stopping) return
  stopping = true
  if (ownsApi && api?.exitCode === null) api.kill(signal)
  if (web?.exitCode === null) web.kill(signal)
}

process.on('SIGINT', () => stop('SIGINT'))
process.on('SIGTERM', () => stop('SIGTERM'))

function isApiListening() {
  return new Promise((resolveApi) => {
    const socket = createConnection({ host: '127.0.0.1', port: 5000 })
    socket.once('connect', () => {
      socket.destroy()
      resolveApi(true)
    })
    socket.once('error', () => {
      socket.destroy()
      resolveApi(false)
    })
  })
}

function findExistingVite() {
  const lockDirectory = resolve(root, 'node_modules/.vite/lock')
  let lockFiles
  try {
    lockFiles = readdirSync(lockDirectory)
  } catch {
    return null
  }

  for (const file of lockFiles) {
    if (!file.endsWith('.json')) continue
    try {
      const record = JSON.parse(readFileSync(resolve(lockDirectory, file), 'utf8'))
      if (record.command !== 'dev' ||
        resolve(record.root).toLowerCase() !== root.toLowerCase() ||
        resolve(record.configFile).toLowerCase() !== resolve(root, 'vite.config.js').toLowerCase())
        continue

      try {
        process.kill(record.pid, 0)
      } catch (error) {
        if (error.code === 'ESRCH') continue
      }

      const url = record.urls?.local?.[0] || record.urls?.network?.[0]
      if (url) return { pid: record.pid, url }
    } catch {
      continue
    }
  }

  return null
}

function waitForApi() {
  const deadline = Date.now() + 60_000

  return new Promise((resolveApi, rejectApi) => {
    const check = () => {
      if (apiStartError) {
        rejectApi(apiStartError)
        return
      }
      if (api?.exitCode !== null || stopping) {
        rejectApi(new Error('The CEMS API stopped before it became available.'))
        return
      }
      if (Date.now() >= deadline) {
        rejectApi(new Error('The CEMS API did not start within 60 seconds. Check its startup output.'))
        return
      }

      const socket = createConnection({ host: '127.0.0.1', port: 5000 })
      socket.once('connect', () => {
        socket.destroy()
        resolveApi()
      })
      socket.once('error', () => {
        socket.destroy()
        setTimeout(check, 300)
      })
    }

    check()
  })
}

try {
  if (await isApiListening()) {
    console.log('Using the CEMS API already running at http://localhost:5000')
  } else {
    api = spawn('dotnet', ['run', '--project', 'cems-api'], {
      cwd: root,
      stdio: 'inherit',
    })
    ownsApi = true
    api.on('error', (error) => {
      apiStartError = error
    })
    api.on('close', (code) => {
      if (stopping) return
      stopping = true
      if (web?.exitCode === null) web.kill()
      process.exitCode = code ?? 1
    })
    await waitForApi()
    console.log('CEMS API is ready at http://localhost:5000')
  }

  if (!stopping) {
    const existingWeb = findExistingVite()
    if (existingWeb) {
      console.log(`Using the Vite frontend already running at ${existingWeb.url}`)
    } else {
      web = spawn(process.execPath, [resolve(root, 'node_modules/vite/bin/vite.js'), ...process.argv.slice(2)], {
        cwd: root,
        stdio: 'inherit',
      })

      web.on('error', (error) => {
        console.error(`Could not start the Vite frontend: ${error.message}`)
        stop('SIGTERM')
        process.exitCode = 1
      })
      web.on('close', (code) => {
        if (stopping) return
        stopping = true
        if (ownsApi && api?.exitCode === null) api.kill()
        process.exitCode = code ?? 1
      })
    }
  }
} catch (error) {
  console.error(`Could not start CEMS: ${error.message}`)
  stop('SIGTERM')
  process.exitCode = 1
}
