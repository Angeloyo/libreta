import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { imageSize } from '../core/model.ts'
import type { Op } from '../core/ops.ts'
import { UserError } from './errors.ts'
import { HOME } from './library.ts'

export const ASSETS = join(HOME, '.assets')

const MIME = { png: 'image/png', jpg: 'image/jpeg' }
const mime = (name: string) => MIME[name.endsWith('.jpg') ? 'jpg' : 'png']

function measure(data: Buffer): { ext: 'png' | 'jpg'; w: number; h: number } | undefined {
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) return { ext: 'png', w: data.readUInt32BE(16), h: data.readUInt32BE(20) }
  if (data[0] !== 0xff || data[1] !== 0xd8) return undefined
  for (let i = 2; i + 9 < data.length; ) {
    if (data[i] !== 0xff) return undefined
    const marker = data[i + 1]
    if (marker === 0xff) i++
    else if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { ext: 'jpg', h: data.readUInt16BE(i + 5), w: data.readUInt16BE(i + 7) }
    else i += 2 + data.readUInt16BE(i + 2)
  }
}

function toPng(data: Buffer): Buffer {
  const dir = mkdtempSync(join(tmpdir(), 'libreta-image-'))
  try {
    writeFileSync(join(dir, 'in'), data)
    execFileSync('sips', ['-s', 'format', 'png', join(dir, 'in'), '--out', join(dir, 'out.png')], { stdio: 'ignore' })
    return readFileSync(join(dir, 'out.png'))
  } catch {
    throw new UserError("that isn't an image Libreta can show — use a PNG, JPEG or WebP")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function storeImage(data: Buffer): string {
  let image = measure(data)
  if (!image) {
    data = toPng(data)
    image = measure(data)!
  }
  const name = `${createHash('sha256').update(data).digest('hex').slice(0, 16)}-${image.w}x${image.h}.${image.ext}`
  mkdirSync(ASSETS, { recursive: true })
  if (!existsSync(join(ASSETS, name))) writeFileSync(join(ASSETS, name), data)
  return name
}

function addImage(src: string, cwd: string): string {
  if (imageSize(src) && existsSync(join(ASSETS, src))) return src
  const file = resolve(cwd, src.replace(/^~(?=\/|$)/, homedir()))
  if (!existsSync(file)) throw new UserError(`no image file at ${file}`)
  return storeImage(readFileSync(file))
}

export function storeImages(ops: Op[], cwd: string, where = (i: number) => `op ${i + 1}`): string[] {
  const errors: string[] = []
  ops.forEach((op, i) => {
    if ((op.op !== 'create' && op.op !== 'update') || op.src === undefined) return
    try {
      op.src = addImage(op.src, cwd)
    } catch (e) {
      if (!(e instanceof UserError)) throw e
      errors.push(`${where(i)}: ${e.message}`)
    }
  })
  return errors
}

export function sendAsset(name: string, res: ServerResponse): void {
  const file = join(ASSETS, name)
  if (!imageSize(name) || !existsSync(file)) return void res.writeHead(404).end()
  res.writeHead(200, { 'content-type': mime(name), 'cache-control': 'public, max-age=31536000, immutable' })
  res.end(readFileSync(file))
}

export function assetData(name: string): string {
  const file = join(ASSETS, name)
  return existsSync(file) ? `data:${mime(name)};base64,${readFileSync(file).toString('base64')}` : ''
}
