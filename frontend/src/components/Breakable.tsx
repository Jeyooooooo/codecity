import { Fragment } from 'react'

const MIN_LENGTH = 16
// After a separator, and before the capital letters in names such as BarChartView
const BREAKS = /(?<=[_./-])(?=\w)|(?<=[a-z\d])(?=[A-Z])/

/** Text in which long names and paths wrap between their parts, not in the middle of a word. */
export function Breakable({ text }: { text: string }) {
  return text.split(/(\s+)/).map((word, i) => (
    <Fragment key={i}>
      {word.length < MIN_LENGTH
        ? word
        : word.split(BREAKS).map((part, j) => (
            <Fragment key={j}>
              {j > 0 && <wbr />}
              {part}
            </Fragment>
          ))}
    </Fragment>
  ))
}
