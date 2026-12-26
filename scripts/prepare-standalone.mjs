import * as fs from 'fs'
import * as path from 'path'

const rootDir = process.cwd()
const nextDir = path.join(rootDir, '.next')
const standaloneDir = path.join(nextDir, 'standalone')
const staticSrc = path.join(nextDir, 'static')
const staticDest = path.join(standaloneDir, '.next', 'static')
const publicSrc = path.join(rootDir, 'public')
const publicDest = path.join(standaloneDir, 'public')

if (!fs.existsSync(standaloneDir)) {
  console.error('Error: .next/standalone does not exist. Run "next build" first.')
  process.exit(1)
}

// 1. Copy .next/static -> .next/standalone/.next/static
if (fs.existsSync(staticSrc)) {
  fs.mkdirSync(path.dirname(staticDest), { recursive: true })
  fs.cpSync(staticSrc, staticDest, { recursive: true, force: true })
  console.log('Copied .next/static to .next/standalone/.next/static')
}

// 2. Copy public/ (excluding public/uploads) -> .next/standalone/public
if (fs.existsSync(publicSrc)) {
  fs.mkdirSync(publicDest, { recursive: true })
  for (const entry of fs.readdirSync(publicSrc, { withFileTypes: true })) {
    if (entry.name === 'uploads') continue
    const srcPath = path.join(publicSrc, entry.name)
    const destPath = path.join(publicDest, entry.name)
    fs.cpSync(srcPath, destPath, { recursive: true, force: true })
  }
  // Ensure public/uploads is not present inside standalone bundle
  const bundledUploads = path.join(publicDest, 'uploads')
  if (fs.existsSync(bundledUploads)) {
    fs.rmSync(bundledUploads, { recursive: true, force: true })
  }
  console.log('Copied public/ (excluding uploads) to .next/standalone/public')
}

// 3. Copy prisma/migrations and prisma/schema.prisma -> .next/standalone/prisma
const prismaSrc = path.join(rootDir, 'prisma')
const prismaDest = path.join(standaloneDir, 'prisma')
fs.mkdirSync(prismaDest, { recursive: true })

const migrationsSrc = path.join(prismaSrc, 'migrations')
if (fs.existsSync(migrationsSrc)) {
  fs.cpSync(migrationsSrc, path.join(prismaDest, 'migrations'), {
    recursive: true,
    force: true,
  })
  console.log('Copied prisma/migrations to .next/standalone/prisma/migrations')
}

const schemaSrc = path.join(prismaSrc, 'schema.prisma')
if (fs.existsSync(schemaSrc)) {
  fs.copyFileSync(schemaSrc, path.join(prismaDest, 'schema.prisma'))
}

// Remove any SQLite .db files that might have been traced into standalone/prisma
for (const entry of fs.readdirSync(prismaDest)) {
  if (
    entry.endsWith('.db') ||
    entry.endsWith('.db-journal') ||
    entry.endsWith('.db-wal') ||
    entry.endsWith('.db-shm')
  ) {
    fs.rmSync(path.join(prismaDest, entry), { force: true })
  }
}

// 4. Ensure Prisma engine binaries and sharp are present in standalone/node_modules
const prismaClientSrc = path.join(rootDir, 'node_modules', '.prisma', 'client')
const prismaClientDest = path.join(standaloneDir, 'node_modules', '.prisma', 'client')
if (fs.existsSync(prismaClientSrc)) {
  fs.mkdirSync(prismaClientDest, { recursive: true })
  fs.cpSync(prismaClientSrc, prismaClientDest, { recursive: true, force: true })
}

const engineFiles = fs.existsSync(prismaClientDest)
  ? fs.readdirSync(prismaClientDest).filter((f) => f.endsWith('.node'))
  : []
if (engineFiles.length === 0) {
  console.error('Error: No Prisma .node engine binaries found in .next/standalone/node_modules/.prisma/client')
  process.exit(1)
}
console.log('Verified Prisma engine binaries:', engineFiles.join(', '))

const sharpDest = path.join(standaloneDir, 'node_modules', 'sharp')
if (!fs.existsSync(sharpDest)) {
  const sharpSrc = path.join(rootDir, 'node_modules', 'sharp')
  if (fs.existsSync(sharpSrc)) {
    fs.cpSync(sharpSrc, sharpDest, { recursive: true, force: true })
  }
}
const imgSrc = path.join(rootDir, 'node_modules', '@img')
const imgDest = path.join(standaloneDir, 'node_modules', '@img')
if (fs.existsSync(imgSrc) && !fs.existsSync(imgDest)) {
  fs.cpSync(imgSrc, imgDest, { recursive: true, force: true })
}
if (!fs.existsSync(sharpDest)) {
  console.error('Error: sharp module not found in .next/standalone/node_modules/sharp')
  process.exit(1)
}
// 5. Remove any local .env files copied into standalone root
for (const entry of fs.readdirSync(standaloneDir)) {
  if (entry === '.env' || entry.startsWith('.env.')) {
    fs.rmSync(path.join(standaloneDir, entry), { force: true })
    console.log(`Removed ${entry} from .next/standalone`)
  }
}

console.log('Verified sharp module in .next/standalone/node_modules/sharp')
console.log('Standalone bundle is ready at .next/standalone')

