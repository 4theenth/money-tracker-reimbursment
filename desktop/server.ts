import * as fs from 'fs'
import * as net from 'net'
import * as path from 'path'
import { spawn, type ChildProcess } from 'child_process'

export interface StandaloneServerOptions {
  userDataDir: string
  logsDir: string
  isPackaged: boolean
  appPath: string
  resourcesPath: string
  desktopToken?: string
}

export interface RunningStandaloneServer {
  port: number
  url: string
  logFile: string
  stop: () => Promise<void>
}

export const PREFERRED_DESKTOP_PORT = 37421

function tryBindPort(port: number): Promise<number | null> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.unref()
    server.once('error', () => {
      resolve(null)
    })
    server.listen(port, '127.0.0.1', () => {
      const address = server.address()
      const boundPort = address && typeof address !== 'string' ? address.port : null
      server.close(() => resolve(boundPort))
    })
  })
}

/**
 * Prefers a stable localhost port so browser storage (e.g. theme preference) persists
 * across desktop restarts, falling back to an ephemeral free port if occupied.
 */
export async function findFreePort(preferredPort = PREFERRED_DESKTOP_PORT): Promise<number> {
  if (preferredPort > 0) {
    const preferred = await tryBindPort(preferredPort)
    if (preferred !== null) {
      return preferred
    }
  }

  const ephemeral = await tryBindPort(0)
  if (ephemeral === null) {
    throw new Error('Gagal menentukan port lokal kosong')
  }
  return ephemeral
}

export function resolveStandaloneDir(
  isPackaged: boolean,
  appPath: string,
  resourcesPath: string
): string {
  if (isPackaged) {
    return path.join(resourcesPath, 'standalone')
  }
  return path.join(appPath, '.next', 'standalone')
}

function getTodayLogFile(logsDir: string): string {
  const now = new Date()
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  return path.join(logsDir, `server-${stamp}.log`)
}

async function waitForServerReady(
  url: string,
  child: ChildProcess,
  getStderrTail: () => string,
  timeoutMs = 30000
): Promise<void> {
  const start = Date.now()

  while (Date.now() - start < timeoutMs) {
    if (child.exitCode !== null) {
      const tail = getStderrTail()
      throw new Error(
        `Server lokal berhenti sebelum siap (exit code ${child.exitCode}).${tail ? `\n\nDetail:\n${tail}` : ''}`
      )
    }

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
      if (res.status < 500) {
        return
      }
    } catch {
      // Server still booting
    }

    await new Promise((r) => setTimeout(r, 250))
  }

  const tail = getStderrTail()
  throw new Error(
    `Server lokal tidak merespons dalam ${Math.round(timeoutMs / 1000)} detik.${tail ? `\n\nDetail:\n${tail}` : ''}`
  )
}

export async function startStandaloneServer(
  options: StandaloneServerOptions
): Promise<RunningStandaloneServer> {
  fs.mkdirSync(options.userDataDir, { recursive: true })
  fs.mkdirSync(options.logsDir, { recursive: true })

  const standaloneDir = resolveStandaloneDir(
    options.isPackaged,
    options.appPath,
    options.resourcesPath
  )
  const serverScript = path.join(standaloneDir, 'server.js')

  if (!fs.existsSync(serverScript)) {
    throw new Error(
      `File server standalone tidak ditemukan di:\n${serverScript}\n\nJalankan "npm run build" lalu "npm run prepare-standalone" terlebih dahulu.`
    )
  }

  const port = await findFreePort()
  const url = `http://127.0.0.1:${port}`
  const dbPath = path.join(options.userDataDir, 'money-tracker.db')
  const dbUrl = `file:${dbPath.replace(/\\/g, '/')}`
  const logFile = getTodayLogFile(options.logsDir)

  const logStream = fs.createWriteStream(logFile, { flags: 'a' })
  const writeLog = (chunk: string) => {
    const line = `[${new Date().toISOString()}] ${chunk}`
    logStream.write(line)
  }

  writeLog(`Starting standalone server on ${url} (cwd=${standaloneDir}, dataDir=${options.userDataDir})\n`)

  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    NODE_ENV: 'production',
    MONEY_TRACKER_DATA_DIR: options.userDataDir,
    DATABASE_URL: dbUrl,
    ...(options.desktopToken ? { MONEY_TRACKER_DESKTOP_TOKEN: options.desktopToken } : {}),
  }

  const child = spawn(process.execPath, [serverScript], {
    cwd: standaloneDir,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })

  const stderrLines: string[] = []

  child.stdout?.on('data', (data: Buffer) => {
    writeLog(`[stdout] ${data.toString('utf8')}`)
  })

  child.stderr?.on('data', (data: Buffer) => {
    const text = data.toString('utf8')
    writeLog(`[stderr] ${text}`)
    stderrLines.push(...text.split(/\r?\n/).filter(Boolean))
    if (stderrLines.length > 20) {
      stderrLines.splice(0, stderrLines.length - 20)
    }
  })

  child.on('exit', (code, signal) => {
    writeLog(`Server exited (code=${code}, signal=${signal})\n`)
  })

  const stop = async () => {
    if (child.exitCode === null && !child.killed) {
      writeLog('Stopping standalone server...\n')
      child.kill()
      await new Promise<void>((resolve) => {
        const timer = setTimeout(() => {
          if (child.exitCode === null) {
            try {
              child.kill('SIGKILL')
            } catch {
              // Already exited
            }
          }
          resolve()
        }, 4000)

        child.once('exit', () => {
          clearTimeout(timer)
          resolve()
        })
      })
    }

    await new Promise<void>((resolve) => {
      logStream.end(() => resolve())
    })
  }

  try {
    await waitForServerReady(url, child, () => stderrLines.slice(-8).join('\n'))
  } catch (error) {
    await stop()
    throw error
  }

  return {
    port,
    url,
    logFile,
    stop,
  }
}
