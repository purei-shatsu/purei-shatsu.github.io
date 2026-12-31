// Browser token flow: the app never holds a refresh token or a client secret, it asks Google
// for a fresh hour-long token and asks again silently once that one runs out.
const SCRIPT = 'https://accounts.google.com/gsi/client'
const SCOPE = 'https://www.googleapis.com/auth/drive.file'
const CONNECTED_KEY = 'book-reader-drive'
const TOKEN_KEY = 'book-reader-drive-token'

type TokenResponse = { access_token?: string; expires_in?: number; error?: string }
type TokenClient = { requestAccessToken: (options: { prompt: string }) => void }

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string
            scope: string
            callback: (response: TokenResponse) => void
            error_callback: (error: { type?: string }) => void
          }) => TokenClient
        }
      }
    }
  }
}

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined

let loading: Promise<void> | null = null
let client: TokenClient | null = null
let waiting: { resolve: (value: string) => void; reject: (error: Error) => void } | null = null

export function connected() {
  return localStorage.getItem(CONNECTED_KEY) === 'yes'
}

export function forget() {
  localStorage.removeItem(CONNECTED_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

// The token outlives the page it was asked for, and the reader is a window the user closes and
// reopens all day: kept in memory it costs a Google window on every launch.
function held(): { value: string; until: number } | null {
  const raw = localStorage.getItem(TOKEN_KEY)
  return raw ? JSON.parse(raw) : null
}

export function drop() {
  localStorage.removeItem(TOKEN_KEY)
}

function script() {
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const tag = document.createElement('script')
      tag.src = SCRIPT
      tag.async = true
      tag.onload = () => resolve()
      tag.onerror = () => reject(new Error('Google sign-in could not be loaded'))
      document.head.appendChild(tag)
    })
  }
  return loading
}

// Chrome only opens the sign-in popup while the click is still live, and loading Google's
// script first spends that: the first press lost the popup every time, the second had the
// script already and worked. Fetching it on mount leaves the click nothing to wait on.
export function warm() {
  ready().catch(() => {})
}

async function ready() {
  if (client) return client
  if (!clientId) throw new Error('no VITE_GOOGLE_CLIENT_ID in this build, see SYNC.md')
  await script()
  client = window.google!.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPE,
    callback: (response) => {
      const pending = waiting
      waiting = null
      if (!pending) return
      if (response.access_token) {
        const until = Date.now() + (response.expires_in ?? 3600) * 1000
        localStorage.setItem(TOKEN_KEY, JSON.stringify({ value: response.access_token, until }))
        localStorage.setItem(CONNECTED_KEY, 'yes')
        pending.resolve(response.access_token)
      } else {
        pending.reject(new Error(response.error ?? 'Google refused the token'))
      }
    },
    error_callback: (error) => {
      const pending = waiting
      waiting = null
      pending?.reject(new Error(error.type ?? 'Google sign-in was closed'))
    },
  })
  return client
}

// `prompt: ''` is what keeps the renewal quiet: Google only shows the account chooser when it
// has no session to lean on, which after the first consent means a fresh install.
export async function accessToken(prompt = ''): Promise<string> {
  const current = held()
  if (current && current.until - 60_000 > Date.now()) return current.value
  const tokenClient = await ready()
  if (waiting) throw new Error('A sign-in is already in flight')
  return new Promise<string>((resolve, reject) => {
    waiting = { resolve, reject }
    tokenClient.requestAccessToken({ prompt })
  })
}

export function connect() {
  return accessToken('consent')
}
