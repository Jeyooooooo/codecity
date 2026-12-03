import { Link } from 'react-router'
import { formatCount } from '../format'
import type { ShowcaseEntry } from '../types/analysis'

export function ShowcaseGallery({ entries }: { entries: ShowcaseEntry[] }) {
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {entries.map(({ repo, file, files, thumbnail }) => (
        <li key={file}>
          <Link
            to={`/city/${repo}`}
            className="group block rounded border border-survey/60 bg-plan-deep hover:border-model"
          >
            {thumbnail && (
              <img
                src={`/showcase/${thumbnail}`}
                alt=""
                width={720}
                height={480}
                loading="lazy"
                className="block h-auto w-full"
              />
            )}
            <span className="flex items-baseline justify-between gap-4 border-t border-survey/60 px-4 py-3">
              <span className="font-semibold wrap-anywhere">{repo}</span>
              <span className="shrink-0 text-note text-survey tabular-nums">
                {formatCount(files, 'file')}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
