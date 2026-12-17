import type { AppEvent, Body } from './events'

const NAME = 'book-reader'
const VERSION = 1
const DEVICE_KEY = 'book-reader-device'
const SEQ_KEY = 'book-reader-seq'

type StoredBook = { id: string; name: string; bytes: ArrayBuffer }

let opening: Promise<IDBDatabase> | null = null

function db() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      const request = indexedDB.open(NAME, VERSION)
      request.onupgradeneeded = () => {
        const events = request.result.createObjectStore('events', { keyPath: 'id' })
        events.createIndex('device', 'device')
        request.result.createObjectStore('books', { keyPath: 'id' })
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  return opening
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

// Served over plain http on the phone, so no crypto.randomUUID and no subtle digest for the book id.
export function deviceId() {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
}

export function noteId() {
  return `${deviceId()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export function bookIdFor(file: File) {
  return `${file.name}:${file.size}`
}

export async function append(body: Body) {
  const device = deviceId()
  const seq = Number(localStorage.getItem(SEQ_KEY) ?? 0) + 1
  localStorage.setItem(SEQ_KEY, String(seq))
  const event = { ...body, id: `${device}:${seq}`, device, seq, at: Date.now() } as AppEvent
  const store = (await db()).transaction('events', 'readwrite').objectStore('events')
  await done(store.put(event))
  return event
}

export async function readLog(): Promise<AppEvent[]> {
  const store = (await db()).transaction('events').objectStore('events')
  return done(store.getAll() as IDBRequest<AppEvent[]>)
}

export async function putBook(book: StoredBook) {
  const store = (await db()).transaction('books', 'readwrite').objectStore('books')
  await done(store.put(book))
}

export async function getBook(id: string): Promise<StoredBook | undefined> {
  const store = (await db()).transaction('books').objectStore('books')
  return done(store.get(id) as IDBRequest<StoredBook | undefined>)
}

// Only the current book is kept, so opening another one frees the bytes of every other.
export async function keepOnly(id: string) {
  const store = (await db()).transaction('books', 'readwrite').objectStore('books')
  const keys = await done(store.getAllKeys())
  for (const key of keys) {
    if (key !== id) store.delete(key)
  }
}

// Events are keyed by device and seq, so folding the same remote log twice writes the same rows.
export async function putEvents(events: AppEvent[]) {
  const transaction = (await db()).transaction('events', 'readwrite')
  const store = transaction.objectStore('events')
  for (const event of events) store.put(event)
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
  })
}
