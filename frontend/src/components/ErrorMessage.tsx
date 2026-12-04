import type { ApiError, ApiErrorKind } from '../api/client'
import { PageLink } from './PageLink'
import { RepoInput } from './RepoInput'
import { primaryButton, textLink } from './styles'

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
  return (
    <section className="w-full max-w-2xl">
      <div role="alert">
        <h1 className="text-display leading-[1.05] font-black text-balance max-lg:text-title">
          {TITLES[error.kind]}
        </h1>
        <p className="mt-2 text-lead font-semibold wrap-anywhere text-moss">{repo}</p>
        <p className="mt-5 text-lead">{error.message}</p>
      </div>
      <div className="mt-7 max-w-xl">
        {CAN_RETRY.has(error.kind) ? (
          <button type="button" onClick={onRetry} className={primaryButton}>
            Try again
          </button>
        ) : (
          <RepoInput initialValue={error.kind === 'too-large' ? '' : repo} />
        )}
      </div>
      <p className="mt-7">
        <PageLink to="/#showcase" className={textLink}>
          Open a city from the showcase
        </PageLink>
      </p>
    </section>
  )
}
