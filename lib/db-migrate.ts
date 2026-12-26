import * as fs from 'fs'
import * as path from 'path'
import { prisma } from '@/lib/prisma'
import { getDataDir } from '@/lib/paths'

const DEFAULT_CATEGORIES = [
  // Income Categories
  { name: 'Gaji', type: 'income', icon: '💰', color: '#10b981' },
  { name: 'Bonus', type: 'income', icon: '🎁', color: '#34d399' },
  { name: 'Investasi', type: 'income', icon: '📈', color: '#6ee7b7' },
  { name: 'Freelance', type: 'income', icon: '💼', color: '#059669' },
  { name: 'Reimbursement Diterima', type: 'income', icon: '💵', color: '#047857' },

  // Expense Categories
  { name: 'Makanan & Minuman', type: 'expense', icon: '🍔', color: '#ef4444' },
  { name: 'Transportasi', type: 'expense', icon: '🚗', color: '#f97316' },
  { name: 'Kost', type: 'expense', icon: '🏠', color: '#f59e0b' },
  { name: 'Utilitas', type: 'expense', icon: '💡', color: '#eab308' },
  { name: 'Kesehatan', type: 'expense', icon: '🏥', color: '#84cc16' },
  { name: 'Hiburan', type: 'expense', icon: '🎮', color: '#22c55e' },
  { name: 'Persepuluhan', type: 'expense', icon: '🙏', color: '#14b8a6' },
  { name: 'Pendidikan', type: 'expense', icon: '📚', color: '#06b6d4' },
  { name: 'Tabungan', type: 'expense', icon: '💎', color: '#0ea5e9' },
  { name: 'Lain-lain', type: 'expense', icon: '📦', color: '#6b7280' },
  { name: 'Reimbursement Kantor', type: 'expense', icon: '🏢', color: '#8b5cf6' },
]

const DEFAULT_REIMBURSEMENT_CATEGORIES = [
  { name: 'ATK (Alat Tulis Kantor)', icon: '✏️' },
  { name: 'Konsumsi Meeting', icon: '☕' },
  { name: 'Transportasi', icon: '🚕' },
  { name: 'Materai & Dokumen', icon: '📄' },
  { name: 'Listrik & Utilitas', icon: '⚡' },
  { name: 'Internet & Komunikasi', icon: '📡' },
  { name: 'Peralatan Kantor', icon: '🖥️' },
  { name: 'Perlengkapan Kebersihan', icon: '🧹' },
  { name: 'Fotokopi & Print', icon: '🖨️' },
  { name: 'Parkir', icon: '🅿️' },
  { name: 'Lain-lain', icon: '📦' },
]

const DEFAULT_APP_SETTINGS = [
  { key: 'company_name', value: 'Perusahaan Saya' },
  { key: 'currency', value: 'IDR' },
  { key: 'date_format', value: 'DD/MM/YYYY' },
  { key: 'theme', value: 'light' },
]

const MAX_PRE_MIGRATION_BACKUPS = 5

let migrationPromise: Promise<void> | null = null

/**
 * Splits a SQL migration script into individual executable statements.
 */
export function splitSqlStatements(sql: string): string[] {
  const withoutComments = sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')

  return withoutComments
    .split(';')
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0)
}

/**
 * Resolves the filesystem path of the SQLite database from DATABASE_URL,
 * or returns null for non-file URLs.
 */
export function resolveSqliteFilePath(dbUrl = process.env.DATABASE_URL): string | null {
  if (!dbUrl || !dbUrl.startsWith('file:')) return null

  const rawPath = dbUrl.slice('file:'.length).split('?')[0]
  if (!rawPath || rawPath === ':memory:') return null

  const isAbsolute =
    path.isAbsolute(rawPath) || /^[a-zA-Z]:[\\/]/.test(rawPath)
  return isAbsolute
    ? rawPath
    : path.resolve(process.cwd(), 'prisma', rawPath)
}

/**
 * Ensures the parent directory of the SQLite file exists when DATABASE_URL is a file: URL.
 */
function ensureSqliteDirectoryExists() {
  const resolvedPath = resolveSqliteFilePath()
  if (!resolvedPath) return

  const dir = path.dirname(resolvedPath)
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true })
  }
}

/**
 * Copies the existing SQLite database into a backups folder before applying new migrations.
 * Retains up to MAX_PRE_MIGRATION_BACKUPS pre-migration snapshots.
 */
export function createPreMigrationBackup(dbPath?: string | null): string | null {
  const sourcePath = dbPath ?? resolveSqliteFilePath()
  if (!sourcePath || !fs.existsSync(/*turbopackIgnore: true*/ sourcePath)) {
    return null
  }

  const dataDir = getDataDir()
  const backupsDir = dataDir
    ? path.join(dataDir, 'backups')
    : path.join(path.dirname(sourcePath), 'backups')

  if (!fs.existsSync(/*turbopackIgnore: true*/ backupsDir)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ backupsDir, { recursive: true })
  }

  const now = new Date()
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('')

  const backupPath = path.join(backupsDir, `pre-migration-${stamp}.db`)
  fs.copyFileSync(/*turbopackIgnore: true*/ sourcePath, /*turbopackIgnore: true*/ backupPath)

  // Prune older pre-migration backups beyond retention limit
  const existingBackups = fs
    .readdirSync(/*turbopackIgnore: true*/ backupsDir)
    .filter((name) => name.startsWith('pre-migration-') && name.endsWith('.db'))
    .sort((a, b) => b.localeCompare(a))

  for (const oldName of existingBackups.slice(MAX_PRE_MIGRATION_BACKUPS)) {
    try {
      fs.rmSync(/*turbopackIgnore: true*/ path.join(backupsDir, oldName), { force: true })
    } catch {
      // Non-fatal cleanup error
    }
  }

  return backupPath
}

/**
 * Resolves the path to prisma/migrations directory across dev and standalone environments.
 */
function getMigrationsDir(): string | null {
  const candidates = [
    path.join(process.cwd(), 'prisma', 'migrations'),
    path.join(__dirname, '..', 'prisma', 'migrations'),
  ]

  for (const candidate of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
      return candidate
    }
  }
  return null
}

/**
 * Seeds default categories, reimbursement categories, and settings on a newly initialized database.
 */
async function seedInitialDataIfEmpty() {
  const categoryCount = await prisma.category.count()
  if (categoryCount > 0) return

  await prisma.$transaction(async (tx) => {
    for (const category of DEFAULT_CATEGORIES) {
      await tx.category.create({ data: category })
    }

    const reimbCatCount = await tx.reimbursementCategory.count()
    if (reimbCatCount === 0) {
      for (const category of DEFAULT_REIMBURSEMENT_CATEGORIES) {
        await tx.reimbursementCategory.create({ data: category })
      }
    }

    for (const setting of DEFAULT_APP_SETTINGS) {
      const existing = await tx.appSettings.findUnique({
        where: { key: setting.key },
      })
      if (!existing) {
        await tx.appSettings.create({ data: setting })
      }
    }
  })
}

export async function executeMigrations(options?: { migrationsDir?: string }): Promise<void> {
  ensureSqliteDirectoryExists()

  const migrationsDir = options?.migrationsDir ?? getMigrationsDir()
  if (!migrationsDir) {
    console.warn('[db-migrate] Migrations directory not found, skipping auto-migration.')
    return
  }

  const entries = fs
    .readdirSync(/*turbopackIgnore: true*/ migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) =>
      fs.existsSync(/*turbopackIgnore: true*/ path.join(migrationsDir, name, 'migration.sql'))
    )
    .sort((a, b) => a.localeCompare(b))

  if (entries.length === 0) return

  // Check if the database already has existing core tables before _app_migrations is populated
  const existingTables = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('categories', 'transactions', 'reimbursements', 'budget_items')`
  )
  const hasExistingSchema = existingTables.length >= 4

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "_app_migrations" (
      "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
      "name" TEXT NOT NULL UNIQUE,
      "appliedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `)

  const appliedRows = await prisma.$queryRawUnsafe<Array<{ name: string }>>(
    `SELECT "name" FROM "_app_migrations" ORDER BY "name" ASC`
  )
  const appliedSet = new Set(appliedRows.map((row) => row.name))

  // Check whether any pending migration will actually execute SQL against an existing database
  const hasPendingSqlMigration = entries.some((migrationName) => {
    if (appliedSet.has(migrationName)) return false
    const isBaselineMarkOnly =
      appliedSet.size === 0 &&
      hasExistingSchema &&
      migrationName.endsWith('_baseline')
    return !isBaselineMarkOnly
  })

  if (hasExistingSchema && hasPendingSqlMigration) {
    createPreMigrationBackup()
  }

  for (const migrationName of entries) {
    if (appliedSet.has(migrationName)) {
      continue
    }

    // Existing pre-baseline database: mark baseline as applied without running its CREATE TABLE statements
    if (
      appliedSet.size === 0 &&
      hasExistingSchema &&
      migrationName.endsWith('_baseline')
    ) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "_app_migrations" ("name") VALUES (?)`,
        migrationName
      )
      appliedSet.add(migrationName)
      continue
    }

    const sqlPath = path.join(migrationsDir, migrationName, 'migration.sql')
    const sqlContent = fs.readFileSync(/*turbopackIgnore: true*/ sqlPath, 'utf-8')
    const statements = splitSqlStatements(sqlContent)

    await prisma.$transaction(async (tx) => {
      for (const statement of statements) {
        await tx.$executeRawUnsafe(statement)
      }
      await tx.$executeRawUnsafe(
        `INSERT INTO "_app_migrations" ("name") VALUES (?)`,
        migrationName
      )
    })

    appliedSet.add(migrationName)
  }

  // Only auto-seed if this was a brand-new database without pre-existing schema
  if (!hasExistingSchema) {
    await seedInitialDataIfEmpty()
  }
}

/**
 * Runs pending SQL migrations once per server process startup.
 */
export async function runMigrations(): Promise<void> {
  if (process.env.APP_AUTO_MIGRATE === '0') {
    return
  }

  if (!migrationPromise) {
    migrationPromise = executeMigrations().catch((error) => {
      migrationPromise = null
      throw error
    })
  }

  return migrationPromise
}

