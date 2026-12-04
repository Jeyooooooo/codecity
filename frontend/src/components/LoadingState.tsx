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

/** The steps as stops along a road. A marker travels from one to the next. */
export function LoadingState({ repo, step, wokeServer }: LoadingStateProps) {
  // Most of the time the server is awake, and that step would only be noise.
  const steps = STEPS.filter(({ id }) => id !== 'waking' || wokeServer)
  const current = steps.findIndex(({ id }) => id === step)
  return (
    <section className="w-full max-w-xl">
      <h1 className="w-fit sign px-7 pt-6 pb-5 leading-tight">
        <span className="block text-lead font-semibold">On the way to</span>
        <span className="block text-display leading-[1.05] font-extrabold wrap-anywhere max-lg:text-title">
          {repo.slice(repo.indexOf('/') + 1)}
        </span>
      </h1>
      <ol className="relative ml-10 border-l-4 border-dashed border-paper pt-8 pb-2">
        {current >= 0 && (
          <li
            aria-hidden
            className="absolute top-8 left-0 z-10 flex h-10 items-center transition-transform duration-350 ease-in-out motion-reduce:transition-none"
            style={{ transform: `translateY(${current * 100}%)` }}
          >
            <span className="relative -ml-3 size-5 rounded-full border-4 border-paper bg-pin">
              <span className="absolute -inset-1 -z-10 animate-ping rounded-full bg-pin motion-reduce:hidden" />
            </span>
          </li>
        )}
        {steps.map(({ id, label }, i) => (
          <li
            key={id}
            aria-current={i === current ? 'step' : undefined}
            className={`flex h-10 items-center gap-4 text-lead leading-tight transition-colors duration-350 ${i === current ? 'font-extrabold' : 'text-moss'}`}
          >
            <span
              aria-hidden
              className={`-ml-3 size-5 shrink-0 rounded-full border-4 border-paper transition-colors duration-350 ${i < current ? 'bg-sign' : 'bg-sea'}`}
            />
            <span className="pt-1">{label}</span>
          </li>
        ))}
      </ol>
      <p role="status" className="sr-only">
        {steps[current]?.label}
      </p>
      <p className="mt-6 ml-10">
        {step === 'waking'
          ? 'The server sleeps when nobody uses it. Waking up can take a minute.'
          : 'Large repositories can take up to a minute.'}
      </p>
    </section>
  )
}
