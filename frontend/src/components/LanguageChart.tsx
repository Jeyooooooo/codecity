import { Bar, BarChart, LabelList, XAxis, YAxis } from 'recharts'
import { languageSwatches } from '../city/colorModes'
import { formatNumber } from '../format'
import { colors, fonts } from '../theme'
import type { Summary } from '../types/analysis'

const ROW_HEIGHT = 27
const LABEL_WIDTH = 118
const TEXT = { fill: colors.ink, fontFamily: fonts.sans, fontSize: 14 }

/** Share of lines per language, in the colors of the language layer. */
export function LanguageChart({ summary }: { summary: Summary }) {
  const rows = languageRows(summary)
  return (
    <>
      {/* The same numbers are in the table below, which is easier to follow with a screen reader. */}
      <div aria-hidden>
        <BarChart
          responsive
          layout="vertical"
          data={rows}
          style={{ width: '100%', height: rows.length * ROW_HEIGHT }}
          margin={{ top: 0, right: 48, bottom: 0, left: 0 }}
          barSize={14}
          accessibilityLayer={false}
        >
          <XAxis type="number" domain={[0, 'dataMax']} hide />
          <YAxis
            type="category"
            dataKey="label"
            width={LABEL_WIDTH}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={{ ...TEXT, textAnchor: 'start', dx: 8 - LABEL_WIDTH }}
          />
          {/* The outline keeps the pale colors visible on the white panel. */}
          <Bar
            dataKey="lines"
            stroke={colors.moss}
            strokeWidth={1}
            radius={[0, 6, 6, 0]}
            minPointSize={2}
            isAnimationActive={false}
          >
            <LabelList dataKey="share" position="right" offset={8} {...TEXT} />
          </Bar>
        </BarChart>
      </div>
      <table className="sr-only">
        <caption>Lines by language</caption>
        <thead>
          <tr>
            <th scope="col">Language</th>
            <th scope="col">Lines</th>
            <th scope="col">Share</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, lines, share }) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{formatNumber(lines)}</td>
              <td>{share}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function languageRows(summary: Summary) {
  const linesOf = new Map(summary.languages.map(({ language, lines }) => [language, lines]))
  const swatches = languageSwatches(summary)
  const namedLines = swatches
    .filter(({ label }) => label !== 'Other')
    .reduce((sum, { label }) => sum + (linesOf.get(label) ?? 0), 0)
  return swatches.map(({ label, color }) => {
    // "Other" also covers the languages that have no color of their own.
    const lines = label === 'Other' ? summary.lines - namedLines : (linesOf.get(label) ?? 0)
    return { label, lines, fill: color, share: formatShare(lines / Math.max(1, summary.lines)) }
  })
}

function formatShare(share: number): string {
  if (share > 0 && share < 0.001) return '<0.1%'
  return share.toLocaleString('en', { style: 'percent', maximumFractionDigits: 1 })
}
