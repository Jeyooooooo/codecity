import type { CSSProperties, ReactNode } from 'react'
import { KIND_IDS, KINDS, type Kind } from '../city/kinds'
import { KindIcon } from '../components/KindIcon'
import { PageLink } from '../components/PageLink'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { textLink } from '../components/styles'
import { APP_NAME, LIMITS } from '../config'
import { formatNumber } from '../format'
import { useCurrentSection, whenSeen } from '../motion'

const SECTIONS = {
  buildings: 'What the buildings mean',
  descriptions: 'Where descriptions come from',
  metrics: 'What the metrics mean',
  hotspots: 'How hotspots are calculated',
  limits: 'Limits',
  privacy: 'Privacy',
  'prior-work': 'Prior work',
}
const SECTION_IDS = Object.keys(SECTIONS)

const METRICS = [
  ['Lines', 'Lines of text in the file, without blank ones. This sets the height of the building.'],
  ['Changes', 'How many commits touched the file.'],
  ['Last modified', 'The date of the latest commit that touched the file.'],
  ['Contributors', 'How many different people wrote those commits.'],
  ['Language', 'Judged by the file name or its extension.'],
  ['Hotspot score', 'Length and changes combined, from 0 to 1. The next section explains it.'],
]

const KIND_NOTES: Record<Kind, string> = {
  code: "Glass towers. Everything that isn't one of the others.",
  tests:
    'Brick workshops with a saw-tooth roof. Found by folders such as tests, or names such as test_login.py.',
  docs: 'Houses with a pitched roof. Markdown, plain text, licenses, and similar files.',
  data: 'Round storage tanks. JSON, YAML, CSV, settings, and files of an unknown type.',
}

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
    <div className="flex min-h-full flex-col">
      <title>{`About - ${APP_NAME}`}</title>
      <SiteHeader />
      <div className="page-width flex-1 pt-4 pb-20 max-lg:px-3 max-lg:pt-0 max-lg:pb-8 lg:grid lg:grid-cols-[17rem_minmax(0,52rem)] lg:gap-10">
        <SectionList />
        <main className="rounded-panel bg-paper px-14 pt-12 pb-16 max-lg:px-5 max-lg:pt-7 max-lg:pb-10">
          <h1 className="text-display leading-tight font-black">
            About {APP_NAME}
          </h1>
          <p className="mt-4 text-lead">
            {APP_NAME} turns a public GitHub repository into an island city. Each building is a file,
            and each neighborhood is a folder. The point is to find the files that deserve attention first.
          </p>

          <Section id="buildings">
            <ul {...whenSeen} className="space-y-4">
              {KIND_IDS.map((kind, i) => (
                <li key={kind} className="flex items-end gap-4">
                  <div className="rise-in" style={{ '--order': i } as CSSProperties}>
                    <KindIcon kind={kind} className="h-12 w-10" />
                  </div>
                  <p>
                    <strong>{KINDS[kind].label}.</strong> {KIND_NOTES[kind]}
                  </p>
                </li>
              ))}
            </ul>
            <p>
              The tallest files of a folder stand in the middle of its neighborhood. Trees, boats,
              airplanes, birds, and the shape of the coast are only there to make it look like a place.
            </p>
            <p>
              Trains follow the structure of the files. They visit the folders in the order of the file
              list: around a folder, or inside to its subfolders, and then on to the next one. The yellow
              sign above a train names the folder it&apos;s visiting. Folders with many subfolders have
              their own train, and very small folders may be left out.
            </p>
          </Section>

          <Section id="descriptions">
            <p>
              Click a building to read what its file is for. The text is the file&apos;s own: the comment
              at the top of the code, the first paragraph of a document, or the description in a settings
              file. {APP_NAME} doesn&apos;t write any of it, so a description is as good, and as up to
              date, as the project keeps it.
            </p>
            <p>
              Files without such a text show the main names in their code instead: what they define, and
              sometimes what they use from the rest of the project. Some files, such as images and plain
              data, have neither.
            </p>
          </Section>

          <Section id="metrics">
            <dl className="space-y-3">
              {METRICS.map(([term, meaning]) => (
                <div key={term} className="sm:flex sm:gap-6">
                  <dt className="w-36 shrink-0 font-bold">{term}</dt>
                  <dd>{meaning}</dd>
                </div>
              ))}
            </dl>
            <p>
              Building height follows the square root of the line count, so a file with four times the
              lines is twice as tall. Otherwise one huge file would flatten the rest of the city. On the
              walls, every full row of windows is one floor, and the map key says how many lines the
              first floor stands for.
            </p>
          </Section>

          <Section id="hotspots">
            <p>
              A long file that nobody touches rarely causes trouble, and neither does a short one that
              changes every day. Files that are long and change often are where maintenance problems
              tend to collect. The score finds them in three steps:
            </p>
            <ol className="list-decimal space-y-1.5 pl-5 marker:text-moss">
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

          <Section id="limits">
            <ul className="list-disc space-y-1.5 pl-5 marker:text-moss">
              <li>
                Repositories can have up to {LIMITS.repoMegabytes} MB and {formatNumber(LIMITS.files)}{' '}
                files.
              </li>
              <li>
                Only the latest {formatNumber(LIMITS.commits)} commits are read. When a repository has
                more, a note below its welcome sign says that the history is truncated.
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

          <Section id="privacy">
            <p>
              Only public repositories can be analyzed. The server downloads a temporary copy, reads its
              files and history without running anything, and deletes it. What it keeps is the finished
              result, so the same city opens faster next time. Contributors appear only as a number per
              file. Descriptions leave out sentences that contain email addresses, author credits, or
              people&apos;s names, as far as the server can recognize them.
            </p>
            <p>
              There are no accounts and no tracking scripts. The server holds visitors&apos; IP addresses
              in memory for a few minutes to limit how many cities each one can have built. The fonts
              come from Google Fonts, so your browser connects to Google to load them.
            </p>
            <p>
              If you remove a city from the showcase, only your own browser remembers it. The city stays
              there for everyone else.
            </p>
          </Section>

          <Section id="prior-work">
            <p>Showing software as a place is an older idea. These projects came first:</p>
            <ul className="space-y-2">
              {PRIOR_WORK.map(({ name, url, note }) => (
                <li key={name}>
                  <a
                    href={url}
                    className={textLink}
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
      <SiteFooter />
    </div>
  )
}

/** The sections of the page. A marker moves along to the one being read. */
function SectionList() {
  const [current, choose] = useCurrentSection(SECTION_IDS)
  return (
    <nav aria-label="On this page" className="sticky top-8 -ml-4 self-start max-lg:hidden">
      <ul className="relative">
        <li
          aria-hidden
          className="absolute inset-x-0 top-0 h-10 rounded-full bg-paper transition-transform duration-300 ease-out motion-reduce:transition-none"
          style={{ transform: `translateY(${SECTION_IDS.indexOf(current) * 100}%)` }}
        />
        {Object.entries(SECTIONS).map(([id, title]) => (
          <li key={id} className="relative">
            <PageLink
              to={`#${id}`}
              aria-current={id === current ? 'location' : undefined}
              onClick={() => choose(id)}
              className="flex h-10 items-center rounded-full px-4 pt-0.5 leading-tight font-semibold hover:underline hover:decoration-2 hover:underline-offset-4"
            >
              {title}
            </PageLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Section({ id, children }: { id: keyof typeof SECTIONS; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-8 space-y-4 pt-12">
      <h2 className="text-title leading-tight font-extrabold">{SECTIONS[id]}</h2>
      {children}
    </section>
  )
}
