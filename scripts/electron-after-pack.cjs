const fs = require('fs')
const path = require('path')

/**
 * Copies the prepared Next.js standalone bundle (including node_modules, .prisma,
 * @img, .next/static, and prisma/migrations) into Electron's resources/standalone
 * without electron-builder's default dotfile/node_modules exclusions.
 */
exports.default = async function afterPack(context) {
  const projectDir = context.packager.projectDir
  const standaloneSrc = path.join(projectDir, '.next', 'standalone')

  if (!fs.existsSync(standaloneSrc)) {
    throw new Error(
      `Standalone directory not found at ${standaloneSrc}. Run "npm run build" and "npm run prepare-standalone" first.`
    )
  }

  // On macOS, resources live inside <ProductName>.app/Contents/Resources; on Windows/Linux in <appOutDir>/resources
  const resourcesDir =
    context.electronPlatformName === 'darwin'
      ? path.join(
          context.appOutDir,
          `${context.packager.appInfo.productFilename}.app`,
          'Contents',
          'Resources'
        )
      : path.join(context.appOutDir, 'resources')

  const standaloneDest = path.join(resourcesDir, 'standalone')
  fs.rmSync(standaloneDest, { recursive: true, force: true })
  fs.mkdirSync(resourcesDir, { recursive: true })
  fs.cpSync(standaloneSrc, standaloneDest, { recursive: true, force: true })

  // Verify critical runtime assets exist in the packaged standalone bundle
  const requiredPaths = [
    path.join(standaloneDest, 'server.js'),
    path.join(standaloneDest, '.next', 'static'),
    path.join(standaloneDest, 'prisma', 'migrations'),
    path.join(standaloneDest, 'node_modules', 'next'),
    path.join(standaloneDest, 'node_modules', 'sharp'),
    path.join(standaloneDest, 'node_modules', '.prisma', 'client'),
  ]

  for (const requiredPath of requiredPaths) {
    if (!fs.existsSync(requiredPath)) {
      throw new Error(`afterPack verification failed: missing ${requiredPath}`)
    }
  }

  const prismaClientDir = path.join(standaloneDest, 'node_modules', '.prisma', 'client')
  const engines = fs.readdirSync(prismaClientDir).filter((f) => f.endsWith('.node'))
  if (engines.length === 0) {
    throw new Error(`afterPack verification failed: no Prisma .node engine found in ${prismaClientDir}`)
  }

  console.log(
    `[afterPack] Copied & verified standalone bundle at ${standaloneDest} (engines: ${engines.join(', ')})`
  )
}
