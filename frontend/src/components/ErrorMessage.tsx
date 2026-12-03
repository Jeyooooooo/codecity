import { Link } from 'react-router'
import type { ApiError, ApiErrorKind } from '../api/client'
import { RepoInput } from './RepoInput'

const TITLES: Record<ApiErrorKind, string> = {
  invalid: 'Not a GitHub repository',
  'not-found': 'Repository not found',
  'too-large': 'Repository too large',
  empty: 'Nothing to build',
  'rate-limited': 'Too many new cities',
  github: 'GitHub is out of reach',
  timeout: 'Analysis took too long',
  offline: 'No answer from the server',
  unknown: 'Something went wrong',
}

// Trying again only helps with problems that can pass. Otherwise, offer another repository.
const CAN_RETRY: ReadonlySet<ApiErrorKind> = new Set([
  'rate-limited',
  'github',
  'timeout',
  'offline',
  'unknown',
])

interface ErrorMessageProps {
  error: ApiError
  repo: string
  onRetry: () => void
}

export function ErrorMessage({ error, repo, onRetry }: ErrorMessageProps) {
  const canRetry = CAN_RETRY.has(error.kind)
  return (
    <section className="w-full max-w-xl rounded border border-survey bg-plan-deep p-6">
      <div role="alert">
        <h1 className="text-title leading-tight font-semibold font-stretch-expanded">
          {TITLES[error.kind]}
        </h1>
        <p className="mt-1 wrap-anywhere text-survey">{repo}</p>
        <p className="mt-4">{error.message}</p>
      </div>
      <div className="mt-6">
        {canRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="cursor-pointer rounded border border-flag bg-flag px-5 py-2.5 font-semibold text-plan-deep hover:border-model hover:bg-model"
          >
            Try again
          </button>
        ) : (
          <RepoInput initialValue={error.kind === 'too-large' ? '' : repo} />
        )}
      </div>
      <p className="mt-5 border-t border-survey/40 pt-4">
        <Link to="/#showcase" className="underline decoration-survey underline-offset-4">
          Open a city from the showcase
        </Link>
      </p>
    </section>
  )
}
