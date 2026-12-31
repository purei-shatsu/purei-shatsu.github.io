import { accessToken, drop } from './auth'

const API = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files'
const FOLDER = 'application/vnd.google-apps.folder'
const NAME = 'Book Reader'

export type DriveFile = { id: string; name: string; modifiedTime: string; appProperties?: Record<string, string> }

async function send(url: string, init: RequestInit) {
  const token = await accessToken()
  return fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } })
}

// A kept token can be dead well before it expires - revoking the app's access in the Google
// account leaves one behind - and throwing it away is what sends the retry back for a live one.
async function call(url: string, init: RequestInit = {}) {
  let response = await send(url, init)
  if (response.status === 401) {
    drop()
    response = await send(url, init)
  }
  if (!response.ok) throw new Error(`Drive ${response.status}: ${(await response.text()).slice(0, 200)}`)
  return response
}

async function search(query: string) {
  const url = `${API}?q=${encodeURIComponent(query)}&fields=files(id,name,modifiedTime,appProperties)&pageSize=100`
  const { files } = await (await call(url)).json()
  return files as DriveFile[]
}

// The folder is looked up rather than remembered: a remembered id survives him moving the folder
// to the bin, and then every sync fails for good with no way back.
export async function folder() {
  const found = await search(`mimeType='${FOLDER}' and name='${NAME}' and trashed=false`)
  if (found.length) return found[0].id
  const created = await call(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: NAME, mimeType: FOLDER }),
  })
  return (await created.json()).id as string
}

export function list(parent: string) {
  return search(`'${parent}' in parents and trashed=false`)
}

export async function upload(parent: string, file: DriveFile | undefined, name: string, type: string, body: BlobPart, properties?: Record<string, string>) {
  const metadata = file ? { name } : { name, parents: [parent], appProperties: properties }
  const boundary = 'book-reader-' + Date.now().toString(36)
  const head = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`
  const blob = new Blob([head, body, `\r\n--${boundary}--`])
  const url = `${file ? `${UPLOAD}/${file.id}` : UPLOAD}?uploadType=multipart&fields=id,name,modifiedTime`
  const response = await call(url, {
    method: file ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: blob,
  })
  return (await response.json()) as DriveFile
}

export async function text(id: string) {
  return (await call(`${API}/${id}?alt=media`)).text()
}

export async function bytes(id: string, onProgress?: (got: number, total: number | null) => void) {
  const response = await call(`${API}/${id}?alt=media`)
  if (!onProgress || !response.body) return response.arrayBuffer()

  const length = response.headers.get('Content-Length')
  const total = length ? Number(length) : null
  const reader = response.body.getReader()
  const chunks: BlobPart[] = []
  let got = 0
  let told = 0
  onProgress(0, total)
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value as BlobPart)
    got += value.length
    // A book arrives in chunks far smaller than a repaint is worth.
    if (got - told >= 256 * 1024) {
      told = got
      onProgress(got, total)
    }
  }
  onProgress(got, total)
  return new Blob(chunks).arrayBuffer()
}
