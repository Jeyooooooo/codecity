import { Fragment } from 'react'
import type { FileNode } from '../types/analysis'
import { Breakable } from './Breakable'

const MAX_NAMES = 4
const MAX_LETTERS = 90 // names of tests can be whole sentences

/** What the file is for: its own description, or else the main names in its code. */
export function FilePurpose({ file }: { file: FileNode }) {
  const { description, defines = [], uses = [] } = file
  if (description) {
    return (
      <>
        <p className="wrap-anywhere">
          <Breakable text={description} />
        </p>
        <p className="mt-1.5 text-note text-moss">In the file&apos;s own words</p>
      </>
    )
  }
  if (defines.length + uses.length === 0) {
    return <p className="text-moss">This file doesn&apos;t say what it&apos;s for.</p>
  }
  return (
    <>
      {defines.length > 0 && <NameList verb="Defines" names={defines} />}
      {uses.length > 0 && <NameList verb="Uses" names={uses} />}
      <p className="mt-1.5 text-note text-moss">
        Names from the code, because the file doesn&apos;t describe itself
      </p>
    </>
  )
}

/** A sentence such as "Defines a, b, and c." */
function NameList({ verb, names }: { verb: string; names: string[] }) {
  let letters = 0
  const shown = names
    .slice(0, MAX_NAMES)
    .filter((name, i) => (letters += name.length) <= MAX_LETTERS || i === 0)
  const hasMore = names.length > shown.length
  const itemCount = shown.length + (hasMore ? 1 : 0)
  const separatorBefore = (i: number) => {
    if (i === 0) return ' '
    if (i < itemCount - 1) return ', '
    return itemCount === 2 ? ' and ' : ', and '
  }
  return (
    <p>
      {verb}
      {shown.map((name, i) => (
        <Fragment key={name}>
          {separatorBefore(i)}
          <code className="font-mono text-[0.9em] wrap-anywhere">
            <Breakable text={name} />
          </code>
        </Fragment>
      ))}
      {hasMore && `${separatorBefore(itemCount - 1)}more`}.
    </p>
  )
}
