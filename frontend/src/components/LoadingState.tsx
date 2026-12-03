import type { LoadingStep } from '../api/useCity'

const STEPS: { id: LoadingStep; label: string }[] = [
  { id: 'waking', label: 'Waking up the server' },
  { id: 'cloning', label: 'Cloning repository' },
  { id: 'measuring', label: 'Measuring files' },
  { id: 'reading', label: 'Reading history' },
  { id: 'building', label: 'Building city' },
]

interface LoadingStateProps {
  repo: string
  step: LoadingStep | null // null while it isn't clear yet what has to be done
  wokeServer: boolean
}

export function LoadingState({ repo, step, wokeServer }: LoadingStateProps) {
  // Most of the time the server is awake, and that step would only be noise.
  const steps = STEPS.filter(({ id }) => id !== 'waking' || wokeServer)
  const current = steps.findIndex(({ id }) => id === step)
  return (
    <section className="w-full max-w-md rounded border border-survey bg-plan-deep p-6">
      <h1 className="text-title leading-tight font-semibold wrap-anywhere font-stretch-expanded">
        {repo}
      </h1>
      <ol className="mt-5 space-y-2.5">
        {steps.map(({ id, label }, i) => (
          <li
            key={id}
            aria-current={i === current ? 'step' : undefined}
            className={`flex items-center gap-3 ${i === current ? 'font-semibold' : 'text-survey'}`}
          >
            <span
              aria-hidden
              className={`size-3 border ${i === current ? 'border-flag bg-flag' : i < current ? 'border-survey bg-survey' : 'border-survey'}`}
            />
            {label}
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {steps[current]?.label}
      </p>
      <p className="mt-5 border-t border-survey/40 pt-4 text-note text-survey">
        {step === 'waking'
          ? 'The server sleeps when nobody uses it. Waking up can take a minute.'
          : 'Large repositories can take up to a minute.'}
      </p>
    </section>
  )
}
