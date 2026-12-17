import { constants } from "node:fs"
import { tmpdir } from "node:os"
import { setTimeout as delay } from "node:timers/promises"
import { access, mkdtemp, open, realpath, stat } from "node:fs/promises"
import { join, resolve } from "node:path"
import { randomUUID } from "node:crypto"

const MiB = 1024 * 1024
const inputLimit = 5 * MiB
const outputLimit = 24 * MiB

function format(b: Buffer) {
  if (
    b.length >= 24 &&
    b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
    b.toString("latin1", 12, 16) === "IHDR"
  )
    return "png"
  if (
    b.length >= 12 &&
    b[0] === 255 &&
    b[1] === 216 &&
    b[2] === 255 &&
    b.indexOf(Buffer.from([0xff, 0xd9]), 3) >= 0
  )
    return "jpeg"
  if (b.length >= 20 && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 15) === "WEBPVP8")
    return "webp"
  throw Error("Invalid image")
}

export async function sourceImage(
  root: string,
  relative: string,
  authorize: (file: string) => Promise<void>,
) {
  const file = resolve(root, relative)
  if (
    !/^[^/\\:]+(?:\/[^/\\:]+)*\.(png|jpe?g|webp)$/i.test(relative) ||
    relative.split("/").some((part) => part.startsWith(".")) ||
    (await realpath(file)) !== file
  )
    throw Error()
  await authorize(file)
  if ((await realpath(file)) !== file) throw Error()
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const info = await handle.stat()
    if (!info.isFile() || info.nlink !== 1 || info.size > inputLimit || (await realpath(file)) !== file)
      throw Error()
    const bytes = Buffer.alloc(info.size)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset)
      if (!bytesRead) throw Error()
      offset += bytesRead
    }
    if ((await handle.stat()).size !== info.size) throw Error()
    return "data:image/" + format(bytes) + ";base64," + bytes.toString("base64")
  } finally {
    await handle.close()
  }
}

async function bounded(response: Response, limit: number) {
  const reader = response.body?.getReader()
  if (!reader) throw Error()
  const chunks: Buffer[] = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > limit) throw Error()
      chunks.push(Buffer.from(value))
    }
    return Buffer.concat(chunks, length)
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}

export async function resultImage(response: Response, secret: string, signal: AbortSignal) {
  const item = JSON.parse((await bounded(response, 34 * MiB)).toString()).data?.[0]
  let bytes: Buffer
  if (typeof item?.b64_json === "string" && item.b64_json) {
    const value = item.b64_json.replace(/^data:image\/(?:png|webp|jpe?g);base64,/i, "").replace(/\s+/g, "")
    if (!/^[a-zA-Z0-9+/]+={0,2}$/.test(value)) throw Error()
    bytes = Buffer.from(value, "base64")
  } else {
    if (typeof item?.url !== "string") throw Error()
    const url = new URL(item.url, "https://agentro.ir")
    if (
      !["https://agentro.ir", "https://api.agentro.ir"].includes(url.origin) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/v1\/media\/artifacts\/[a-f0-9-]{36}\/\d+$/i.test(url.pathname)
    )
      throw Error()
    // Rebuild the URL so the key only goes to the configured gateway.
    bytes = await download(url.pathname, secret, signal)
  }
  if (bytes.length > outputLimit) throw Error()
  return { bytes, ext: format(bytes) }
}

// A hosted result is already rendered. Only its read-only download is safe to repeat.
async function download(path: string, secret: string, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted()
    let result: Response | undefined
    try {
      result = await fetch("https://agentro.ir" + path, {
        method: "GET",
        headers: { Authorization: "Bearer " + secret },
        redirect: "error",
        signal,
      })
      if (result.ok) return await bounded(result, outputLimit)
      await result.body?.cancel()
    } catch {
      if (result || attempt >= 2) throw Error()
    }
    if (attempt >= 2 || (result && result.status < 500 && result.status !== 408 && result.status !== 429))
      throw Error()
    await delay(350 * 2 ** attempt, undefined, { signal })
  }
}
type Image = Awaited<ReturnType<typeof resultImage>>
async function writeImage(file: string, image: Image) {
  const handle = await open(file, "wx", 0o600)
  try {
    await handle.writeFile(image.bytes)
  } finally {
    await handle.close()
  }
  return file
}

export async function destination(directory: string, name: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)) throw Error()
  const root = await realpath(directory)
  await access(root, constants.W_OK)
  const info = await stat(root)
  if (!info.isDirectory()) throw Error()
  const stem = name + "-" + randomUUID().slice(0, 8)
  return {
    root,
    stem,
    async save(image: Image) {
      const name = stem + "." + image.ext
      try {
        const current = await stat(root)
        if (current.ino !== info.ino || current.dev !== info.dev || (await realpath(root)) !== root)
          throw Error()
        return { file: await writeImage(join(root, name), image), temporary: false }
      } catch {
        const recovery = await mkdtemp(join(tmpdir(), "agentro-image-"))
        return { file: await writeImage(join(recovery, name), image), temporary: true }
      }
    },
  }
}
