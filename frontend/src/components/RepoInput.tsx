import { useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { cityPath, INVALID_REPO_MESSAGE, parseRepo } from '../api/repoRef'
import { canAnimatePages } from '../motion'
import { primaryButton } from './styles'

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
      void navigate(cityPath(repo), { viewTransition: canAnimatePages() })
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
      {/* The field and its button look like one control, so the focus ring goes around both. */}
      <div className="flex rounded-full bg-paper p-1.5 text-ink has-[input:focus-visible]:focus-ring">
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
          className="min-w-0 flex-1 rounded-full bg-transparent px-4 pt-3 pb-2.5 no-focus-ring text-lead leading-tight placeholder:text-moss max-sm:pr-0 max-sm:pl-3 max-sm:text-body"
        />
        <button
          type="submit"
          className={`${primaryButton} shrink-0 max-sm:px-4`}
        >
          Build city
        </button>
      </div>
      <p id={`${id}-error`} role="alert" className="mt-3 px-5 font-semibold empty:hidden">
        {invalid && INVALID_REPO_MESSAGE}
      </p>
    </form>
  )
}
