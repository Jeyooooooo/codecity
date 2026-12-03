/** All calls to the backend. */
import type { Analysis } from '../types/analysis'
import type { RepoRef } from './repoRef'

const API_URL = (
  import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')
).replace(/\/$/, '')

// The backend stops an analysis after 60 seconds, so this only ends requests that got lost.
const REQUEST_TIMEOUT_MS = 90_000
const WAKE_TIMEOUT_MS = 90_000 // a sleeping server on the free plan needs up to a minute
const WAKE_RETRIES_MS = 12_000 // how long to keep trying when the server refuses to answer
const WAKE_RETRY_DELAY_MS = 1_500

export type ApiErrorKind =
  | 'invalid' // 400
  | 'not-found' // 404
  | 'too-large' // 413
  | 'empty' // 422
  | 'rate-limited' // 429
  | 'github' // 502: the backend couldn't reach GitHub
  | 'timeout' // 504
  | 'offline' // no answer from the backend at all
  | 'unknown'

const KIND_BY_STATUS: Record<number, ApiErrorKind> = {
  400: 'invalid',
  404: 'not-found',
  413: 'too-large',
  422: 'empty',
  429: 'rate-limited',
  502: 'github',
  504: 'timeout',
}

export class ApiError extends Error {
  readonly kind: ApiErrorKind

  constructor(kind: ApiErrorKind, message: string) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
  }
}

const offlineError = () =>
  new ApiError(
    'offline',
    "The analysis server didn't answer. Check your connection and try again, or open a city from the showcase.",
  )

const unknownError = () =>
  new ApiError(
    'unknown',
    'The server had an unexpected problem. Try again in a minute, or open a city from the showcase.',
  )

async function request(path: string, timeoutMs: number): Promise<Response> {
  let response: Response
  try {
    response = await fetch(API_URL + path, { signal: AbortSignal.timeout(timeoutMs) })
  } catch {
    throw offlineError() // no connection, no server, or no answer in time
  }
  if (response.ok) return response

  // The backend explains its errors in "detail". Without that, the answer came from something in
  // front of it, such as the hosting provider's proxy while the server starts.
  const body: unknown = await response.json().catch(() => null)
  const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : null
  const kind = KIND_BY_STATUS[response.status]
  if (kind && typeof detail === 'string') throw new ApiError(kind, detail)
  throw [502, 503, 504].includes(response.status) ? offlineError() : unknownError()
}

/** Wait until the backend answers. Safe to call early, just to wake it. */
export async function wakeServer(): Promise<void> {
  const giveUpAt = Date.now() + WAKE_RETRIES_MS
  for (;;) {
    try {
      await request('/api/health', WAKE_TIMEOUT_MS)
      return
    } catch (error) {
      if (!navigator.onLine || Date.now() > giveUpAt) throw error
      await new Promise((resolve) => setTimeout(resolve, WAKE_RETRY_DELAY_MS))
    }
  }
}

// Analyses are slow and rate limited, so asking twice for the same repo shares one request.
const running = new Map<string, Promise<Analysis>>()

export function analyzeRepo({ owner, name }: RepoRef): Promise<Analysis> {
  const path = `/api/analyze/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`
  const key = path.toLowerCase()
  let analysis = running.get(key)
  if (!analysis) {
    analysis = request(path, REQUEST_TIMEOUT_MS)
      .then((response) => response.json() as Promise<Analysis>)
      .finally(() => running.delete(key))
    running.set(key, analysis)
  }
  return analysis
}
