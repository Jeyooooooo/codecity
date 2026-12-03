import { Fragment } from 'react'
import { fileName, folderOf } from '../format'

/** A file path in code type, with the folder dimmed. Long paths wrap after a slash. */
export function FilePath({ path }: { path: string }) {
  const folders = folderOf(path).split('/').slice(0, -1)
  return (
    <span className="font-mono wrap-anywhere">
      <span className="text-survey">
        {folders.map((folder, i) => (
          <Fragment key={i}>
            {folder}/<wbr />
          </Fragment>
        ))}
      </span>
      {fileName(path)}
    </span>
  )
}
