import * as zlib from 'zlib'

export interface ZipEntry {
  name: string
  data: Buffer
}

const LOCAL_FILE_HEADER_SIG = 0x04034b50
const CENTRAL_DIR_HEADER_SIG = 0x02014b50
const EOCD_SIG = 0x06054b50
const UTF8_FLAG = 0x0800

// Standard IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

export function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear())
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f)
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f)
  return { dosTime, dosDate }
}

/**
 * Validates and normalizes a ZIP entry path, rejecting traversal or absolute paths.
 */
export function normalizeSafeZipPath(rawName: string): string {
  if (!rawName || rawName.includes('\0')) {
    throw new Error(`Nama file tidak valid di dalam arsip: ${rawName}`)
  }

  const normalized = rawName.replace(/\\/g, '/').replace(/\/+$/, '')
  if (!normalized) return ''

  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    throw new Error(`Path absolut ditolak di dalam arsip: ${rawName}`)
  }

  const segments = normalized.split('/')
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..' || seg.includes(':')) {
      throw new Error(`Path traversal ditolak di dalam arsip: ${rawName}`)
    }
  }

  return segments.join('/')
}

/**
 * Creates a standard PKZIP buffer from in-memory entries using built-in zlib Deflate.
 */
export function createZipFromEntries(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0
  const { dosTime, dosDate } = toDosDateTime(new Date())

  for (const entry of entries) {
    const safeName = normalizeSafeZipPath(entry.name)
    if (!safeName) continue

    const nameBuf = Buffer.from(safeName, 'utf8')
    const rawData = entry.data
    const crc = crc32(rawData)

    // Use Deflate when it saves bytes; otherwise Store (method 0)
    const deflated = rawData.length > 0 ? zlib.deflateRawSync(rawData) : Buffer.alloc(0)
    const useDeflate = deflated.length < rawData.length
    const method = useDeflate ? 8 : 0
    const compressedData = useDeflate ? deflated : rawData

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(LOCAL_FILE_HEADER_SIG, 0)
    localHeader.writeUInt16LE(20, 4) // version needed: 2.0
    localHeader.writeUInt16LE(UTF8_FLAG, 6)
    localHeader.writeUInt16LE(method, 8)
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(compressedData.length, 18)
    localHeader.writeUInt32LE(rawData.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28) // extra field length

    localParts.push(localHeader, nameBuf, compressedData)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(CENTRAL_DIR_HEADER_SIG, 0)
    centralHeader.writeUInt16LE(20, 4) // version made by
    centralHeader.writeUInt16LE(20, 6) // version needed
    centralHeader.writeUInt16LE(UTF8_FLAG, 8)
    centralHeader.writeUInt16LE(method, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(compressedData.length, 20)
    centralHeader.writeUInt32LE(rawData.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30) // extra length
    centralHeader.writeUInt16LE(0, 32) // comment length
    centralHeader.writeUInt16LE(0, 34) // disk number start
    centralHeader.writeUInt16LE(0, 36) // internal file attrs
    centralHeader.writeUInt32LE(0, 38) // external file attrs
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + compressedData.length
  }

  const centralDirBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(EOCD_SIG, 0)
  eocd.writeUInt16LE(0, 4) // disk number
  eocd.writeUInt16LE(0, 6) // central dir start disk
  eocd.writeUInt16LE(centralParts.length / 2, 8) // entries on disk
  eocd.writeUInt16LE(centralParts.length / 2, 10) // total entries
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20) // comment length

  return Buffer.concat([...localParts, centralDirBuf, eocd])
}

/**
 * Reads all file entries from a standard PKZIP buffer (supporting Store and Deflate).
 */
export function readZipEntries(zipBuffer: Buffer): ZipEntry[] {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error('File bukan arsip ZIP yang valid')
  }

  // Locate End of Central Directory (EOCD) scanning backward (max comment length 65535)
  const minOffset = Math.max(0, zipBuffer.length - 22 - 65535)
  let eocdOffset = -1
  for (let i = zipBuffer.length - 22; i >= minOffset; i--) {
    if (zipBuffer.readUInt32LE(i) === EOCD_SIG) {
      eocdOffset = i
      break
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Header arsip ZIP tidak ditemukan')
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10)
  const centralDirSize = zipBuffer.readUInt32LE(eocdOffset + 12)
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16)

  if (centralDirOffset + centralDirSize > zipBuffer.length) {
    throw new Error('Struktur arsip ZIP rusak')
  }

  const entries: ZipEntry[] = []
  let ptr = centralDirOffset

  for (let i = 0; i < totalEntries; i++) {
    if (ptr + 46 > zipBuffer.length || zipBuffer.readUInt32LE(ptr) !== CENTRAL_DIR_HEADER_SIG) {
      throw new Error('Entri central directory ZIP rusak')
    }

    const method = zipBuffer.readUInt16LE(ptr + 10)
    const expectedCrc = zipBuffer.readUInt32LE(ptr + 16)
    const compressedSize = zipBuffer.readUInt32LE(ptr + 20)
    const uncompressedSize = zipBuffer.readUInt32LE(ptr + 24)
    const nameLen = zipBuffer.readUInt16LE(ptr + 28)
    const extraLen = zipBuffer.readUInt16LE(ptr + 30)
    const commentLen = zipBuffer.readUInt16LE(ptr + 32)
    const localHeaderOffset = zipBuffer.readUInt32LE(ptr + 42)

    const rawName = zipBuffer.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8')
    ptr += 46 + nameLen + extraLen + commentLen

    // Skip directory entries
    if (rawName.endsWith('/') || rawName.endsWith('\\')) {
      continue
    }

    const safeName = normalizeSafeZipPath(rawName)
    if (!safeName) continue

    if (
      localHeaderOffset + 30 > zipBuffer.length ||
      zipBuffer.readUInt32LE(localHeaderOffset) !== LOCAL_FILE_HEADER_SIG
    ) {
      throw new Error(`Header lokal ZIP rusak untuk ${safeName}`)
    }

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compressedSize

    if (dataEnd > zipBuffer.length) {
      throw new Error(`Data file terpotong di dalam arsip untuk ${safeName}`)
    }

    const compressedSlice = zipBuffer.subarray(dataStart, dataEnd)
    let data: Buffer
    if (method === 0) {
      data = Buffer.from(compressedSlice)
    } else if (method === 8) {
      data = zlib.inflateRawSync(compressedSlice)
    } else {
      throw new Error(`Metode kompresi ZIP (${method}) tidak didukung untuk ${safeName}`)
    }

    if (data.length !== uncompressedSize || crc32(data) !== expectedCrc) {
      throw new Error(`Checksum tidak cocok untuk file ${safeName}`)
    }

    entries.push({ name: safeName, data })
  }

  return entries
}
