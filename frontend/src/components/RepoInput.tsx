import { useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { cityPath, INVALID_REPO_MESSAGE, parseRepo } from '../api/repoRef'

export function RepoInput({ initialValue = '' }: { initialValue?: string }) {
  const id = useId()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null!)
  const [text, setText] = useState(initialValue)
  const [invalid, setInvalid] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const repo = parseRepo(text)
    if (repo) {
      void navigate(cityPath(repo))
    } else {
      setInvalid(true)
      input.current.focus()
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={id} className="sr-only">
        Public GitHub repository
      </label>
      <div className="flex gap-2 max-sm:flex-col">
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="url"
          placeholder="owner/repo or GitHub URL"
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={text}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => {
            setText(event.target.value)
            setInvalid(false)
          }}
          className="min-w-0 flex-1 rounded border border-survey bg-plan-deep px-3 py-2.5 placeholder:text-survey"
        />
        <button
          type="submit"
          className="cursor-pointer rounded border border-flag bg-flag px-5 py-2.5 font-semibold text-plan-deep hover:border-model hover:bg-model"
        >
          Build city
        </button>
      </div>
      <p id={`${id}-error`} role="alert" className="mt-2 text-note empty:hidden">
        {invalid && INVALID_REPO_MESSAGE}
      </p>
    </form>
  )
}
