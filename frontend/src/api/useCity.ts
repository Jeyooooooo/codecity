import { useCallback, useEffect, useState } from 'react'
import type { Analysis } from '../types/analysis'
import { analyzeRepo, ApiError, wakeServer } from './client'
import type { RepoRef } from './repoRef'
import { findShowcase } from './showcase'

export type LoadingStep = 'waking' | 'cloning' | 'measuring' | 'reading' | 'building'

export type CityState =
  | { status: 'loading'; step: LoadingStep | null; wokeServer: boolean }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; analysis: Analysis }

const SLOW_SERVER_MS = 2_000

// The backend answers once, when everything is done, so it can't say which of its steps it's on.
// These are typical times: cloning takes most of an analysis. The last one stays until the answer.
const MEASURING_AFTER_MS = 6_000
const READING_AFTER_MS = 9_000

const START: CityState = { status: 'loading', step: null, wokeServer: false }

/** Load a city from the showcase if it's there, otherwise from the backend. */
export function useCity({ owner, name }: RepoRef): [CityState, retry: () => void] {
  const [state, setState] = useState<CityState>(START)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let timers: number[] = []
    let wokeServer = false

    const show = (step: LoadingStep) => {
      if (!cancelled) setState({ status: 'loading', step, wokeServer })
    }
    const showLater = (step: LoadingStep, delay: number) =>
      timers.push(window.setTimeout(() => show(step), delay))
    const clearTimers = () => {
      timers.forEach(clearTimeout)
      timers = []
    }

    async function load() {
      const repo = { owner, name }
      let analysis = await findShowcase(repo)
      if (!analysis) {
        timers.push(
          window.setTimeout(() => {
            wokeServer = true
            show('waking')
          }, SLOW_SERVER_MS),
        )
        await wakeServer()
        clearTimers()
        if (cancelled) return

        show('cloning')
        showLater('measuring', MEASURING_AFTER_MS)
        showLater('reading', READING_AFTER_MS)
        analysis = await analyzeRepo(repo)
        clearTimers()
      }
      show('building')
      await nextPaint() // building blocks the page for a moment, so show the step first
      if (!cancelled) setState({ status: 'ready', analysis })
    }

    setState(START)
    load().catch((reason: unknown) => {
      clearTimers()
      if (cancelled) return
      const error =
        reason instanceof ApiError
          ? reason
          : new ApiError('unknown', 'The city data could not be read. Try again in a minute.')
      setState({ status: 'error', error })
    })
    return () => {
      cancelled = true
      clearTimers()
    }
  }, [owner, name, attempt])

  const retry = useCallback(() => setAttempt((count) => count + 1), [])
  return [state, retry]
}

/** Resolves after the browser has drawn the current state. Doesn't hang in a background tab. */
const nextPaint = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve))
    setTimeout(resolve, 200)
  })
