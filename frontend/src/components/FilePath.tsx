import { Fragment } from 'react'
import { fileName, folderOf } from '../format'
import { Breakable } from './Breakable'

/** A file path in code type: the name first, then its folder. Long paths wrap after a slash. */
export function FilePath({ path }: { path: string }) {
  const folders = folderOf(path).split('/').slice(0, -1)
  return (
    <>
      <span className="block font-mono text-lead leading-snug font-bold wrap-anywhere">
        <Breakable text={fileName(path)} />
      </span>
      <span className="mt-0.5 block font-mono text-note font-normal wrap-anywhere text-moss">
        {folders.length === 0 && 'top level'}
        {folders.map((folder, i) => (
          <Fragment key={i}>
            {folder}/<wbr />
          </Fragment>
        ))}
      </span>
    </>
  )
}
