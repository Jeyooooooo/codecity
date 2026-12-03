import type { ReactNode } from 'react'
import { SiteHeader } from '../components/SiteHeader'
import { APP_NAME, LIMITS } from '../config'
import { formatNumber } from '../format'

const METRICS = [
  ['Lines', 'Lines of text in the file, without blank ones. This sets the height of the building.'],
  ['Changes', 'How many commits touched the file.'],
  ['Last modified', 'The date of the latest commit that touched the file.'],
  ['Contributors', 'How many different people wrote those commits.'],
  ['Language', 'Judged by the file name or its extension.'],
  ['Hotspot score', 'Length and changes combined, from 0 to 1. The next section explains it.'],
]

const PRIOR_WORK = [
  {
    name: 'CodeCity',
    url: 'https://wettel.github.io/codecity.html',
    note: "by Richard Wettel, the research tool that introduced the city metaphor this project's name refers to.",
  },
  {
    name: 'CodeCharta',
    url: 'https://codecharta.com',
    note: 'an open-source tool that shows many kinds of code metrics as 3D maps.',
  },
  {
    name: 'Gource',
    url: 'https://gource.io',
    note: "an animated view of a repository's history, with folders growing like a tree.",
  },
]

export default function About() {
  return (
    <div className="min-h-full p-4 max-lg:p-2">
      <title>{`About - ${APP_NAME}`}</title>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-2 pt-12 pb-20 max-lg:pt-8">
        <h1 className="text-display leading-tight font-bold font-stretch-expanded">
          About {APP_NAME}
        </h1>
        <p className="mt-4 text-lead">
          {APP_NAME} turns a public GitHub repository into a model city. Each building is a file, and
          each platform is a folder. The point is to find the files that deserve attention first.
        </p>

        <Section title="What the metrics mean">
          <dl className="divide-y divide-survey/40 border-y border-survey/40">
            {METRICS.map(([term, meaning]) => (
              <div key={term} className="grid gap-x-6 py-2.5 sm:grid-cols-[9rem_1fr]">
                <dt className="font-semibold">{term}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
          <p>
            Building height follows the square root of the line count, so a file with four times the
            lines is twice as tall. Otherwise one huge file would flatten the rest of the city. The
            scale bar in each city shows what the heights stand for.
          </p>
        </Section>

        <Section title="How hotspots are calculated">
          <p>
            A long file that nobody touches rarely causes trouble, and neither does a short one that
            changes every day. Files that are long and change often are where maintenance problems
            tend to collect. The score finds them in three steps:
          </p>
          <ol className="list-decimal space-y-1.5 pl-5 marker:text-survey">
            <li>
              Compare the file&apos;s length with the longest file in the repository, from 0 to 1.
              This uses a logarithm, so one enormous file doesn&apos;t push every other file toward 0.
            </li>
            <li>
              Compare its number of changes with the most often changed file, also from 0 to 1.
            </li>
            <li>Multiply the two.</li>
          </ol>
          <p>
            Because of the multiplication, a file needs both to score high. Scores are relative to
            their own repository, so don&apos;t compare them between cities. A high score is a reason
            to look at a file, not proof that something is wrong with it.
          </p>
        </Section>

        <Section title="Limits">
          <ul className="list-disc space-y-1.5 pl-5 marker:text-survey">
            <li>
              Repositories can have up to {LIMITS.repoMegabytes} MB and {formatNumber(LIMITS.files)}{' '}
              files.
            </li>
            <li>
              Only the latest {formatNumber(LIMITS.commits)} commits are read. When a repository has
              more, its title block says that the history is truncated.
            </li>
            <li>An analysis stops after {LIMITS.timeoutSeconds} seconds.</li>
            <li>
              Each visitor can have {LIMITS.analysesPerVisitor} new cities built every{' '}
              {LIMITS.analysesWindowMinutes} minutes. Cities that are already built don&apos;t count.
            </li>
            <li>
              Dependencies, build output, lock files, minified files, and binary files are left out.
            </li>
          </ul>
        </Section>

        <Section title="Privacy">
          <p>
            Only public repositories can be analyzed. The server downloads a temporary copy, reads its
            files and history without running anything, and deletes it. What it keeps is the finished
            result, so the same city opens faster next time. Contributors appear only as a number per
            file, never with names or email addresses.
          </p>
          <p>
            There are no accounts and no tracking scripts. The server holds visitors&apos; IP addresses
            in memory for a few minutes to limit how many cities each one can have built. The fonts
            come from Google Fonts, so your browser connects to Google to load them.
          </p>
        </Section>

        <Section title="Prior work">
          <p>Showing software as a place is an older idea. These projects came first:</p>
          <ul className="space-y-2">
            {PRIOR_WORK.map(({ name, url, note }) => (
              <li key={name}>
                <a
                  href={url}
                  className="font-semibold underline decoration-survey underline-offset-4"
                >
                  {name}
                </a>
                , {note}
              </li>
            ))}
          </ul>
        </Section>
      </main>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-12 space-y-4">
      <h2 className="text-title font-semibold font-stretch-expanded">{title}</h2>
      {children}
    </section>
  )
}
