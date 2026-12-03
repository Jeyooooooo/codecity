import { Link } from 'react-router'
import { formatCount } from '../format'
import type { ShowcaseEntry } from '../types/analysis'

/** Islands scattered over the water, each with its sign. */
export function ShowcaseGallery({ entries }: { entries: ShowcaseEntry[] }) {
  return (
    <ul className="flex flex-wrap gap-x-10 gap-y-12 max-lg:flex-col max-lg:gap-y-8">
      {entries.map(({ repo, file, files, thumbnail }) => (
        <li key={file} className="w-96 max-w-full lg:even:mt-20 lg:nth-[3n]:mt-8">
          <Link to={`/city/${repo}`} className="group block rounded-panel">
            {thumbnail && (
              <img
                src={`/showcase/${thumbnail}`}
                alt=""
                width={720}
                height={480}
                loading="lazy"
                className="block h-auto w-full transition-transform duration-300 ease-out group-hover:scale-104 motion-reduce:transition-none"
              />
            )}
            <span className="relative mx-auto -mt-3 block w-fit max-w-full sign px-5 pt-4 pb-3 leading-tight">
              <span className="block font-extrabold wrap-anywhere">{repo}</span>
              <span className="block text-note tabular-nums">{formatCount(files, 'file')}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
