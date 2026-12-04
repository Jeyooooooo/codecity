"""Reads git history: changes, last modified date, and contributor count for each file.

Author names and emails are used only in memory: emails to count distinct people, and names to keep
them out of the file descriptions. They're never part of a result or stored.
"""

from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from .git import Deadline, run_git

_COMMIT_MARK = "commit:"
_EPOCH = datetime(1970, 1, 1, tzinfo=UTC)


@dataclass(frozen=True)
class FileHistory:
    changes: int
    last_modified: date
    contributors: int


@dataclass(frozen=True)
class History:
    files: dict[str, FileHistory]  # only files changed within the analyzed commits
    weeks: dict[str, int]  # ISO week -> commits, oldest first, weeks without commits left out
    commits: int
    oldest_commit: date
    truncated: bool  # True when the repo has older commits that weren't analyzed


@dataclass
class _Tally:
    changes: int = 0
    last_modified: date = date.min
    authors: set[str] = field(default_factory=set)


def read_history(root: Path, *, max_commits: int, deadline: Deadline) -> History:
    """Run one `git log --numstat` pass over the newest `max_commits` commits."""
    output = run_git(
        [
            "log",
            f"--max-count={max_commits + 1}",  # one extra shows whether older commits exist
            "--numstat",
            "-z",  # separate fields with NUL bytes, so unusual file names can't confuse parsing
            "--find-renames",
            "--no-ext-diff",
            "--no-textconv",
            f"--format={_COMMIT_MARK}%H %ct %aE",
        ],
        deadline,
        cwd=root,
    )
    # surrogateescape matches how Python reads file names that aren't valid UTF-8 from disk.
    log = output.decode("utf-8", "surrogateescape")
    return parse_log(log, shallow_commits=_shallow_commits(root), max_commits=max_commits)


def read_author_names(root: Path, *, max_commits: int, deadline: Deadline) -> set[str]:
    """The names in the analyzed commits, only meant for keeping them out of the result."""
    output = run_git(
        ["log", f"--max-count={max_commits}", "-z", "--format=%aN"], deadline, cwd=root
    )
    return set(output.decode("utf-8", "replace").split("\0"))


def _shallow_commits(root: Path) -> frozenset[str]:
    """Commits whose parents weren't downloaded because of the clone depth."""
    shallow_file = root / ".git" / "shallow"
    if not shallow_file.exists():
        return frozenset()
    return frozenset(shallow_file.read_text("ascii").split())


def parse_log(log: str, *, shallow_commits: frozenset[str], max_commits: int) -> History:
    """Parse `git log --numstat -z` output, newest commit first.

    The NUL-separated fields look like this:
        commit:<id> <time> <email>     starts a commit
        <added> TAB <removed> TAB <path>
        <added> TAB <removed> TAB      a rename: the next two fields are the old and new path
    """
    tallies: dict[str, _Tally] = {}
    weeks: Counter[str] = Counter()
    # Old path -> current path, so a renamed file keeps the changes made under its old name.
    renamed_to: dict[str, str] = {}
    # Renames in the commit being read. They only apply to older commits, so they wait here.
    new_renames: dict[str, str] = {}
    commits = 0
    oldest = date.max
    truncated = bool(shallow_commits)
    count_files = True
    day, author = date.min, ""

    fields = iter(log.split("\0"))
    for raw_field in fields:
        entry = raw_field.removeprefix("\n")
        if not entry:
            continue

        if entry.startswith(_COMMIT_MARK):
            if commits == max_commits:
                truncated = True
                break
            renamed_to.update(new_renames)
            new_renames.clear()
            commit_id, timestamp, author = entry.removeprefix(_COMMIT_MARK).split(" ", 2)
            author = author.lower()
            day = _to_date(int(timestamp))
            commits += 1
            oldest = min(oldest, day)
            year, week, _ = day.isocalendar()
            weeks[f"{year:04d}-W{week:02d}"] += 1
            # Without its parent, a shallow commit looks like it added every file in the repo.
            # Counting that would give each file a change that never happened.
            count_files = commit_id not in shallow_commits
            continue

        path = entry.split("\t", 2)[2]
        old_path = None
        if not path:
            old_path, path = next(fields), next(fields)
        if not count_files:
            continue
        path = renamed_to.get(path, path)
        if old_path:
            new_renames[old_path] = path
        tally = tallies.setdefault(path, _Tally())
        tally.changes += 1
        tally.last_modified = max(tally.last_modified, day)
        tally.authors.add(author)

    return History(
        files={
            path: FileHistory(tally.changes, tally.last_modified, len(tally.authors))
            for path, tally in tallies.items()
        },
        weeks=dict(sorted(weeks.items())),
        commits=commits,
        oldest_commit=oldest,
        truncated=truncated,
    )


def _to_date(timestamp: int) -> date:
    """Convert a commit time to a UTC date. Commit times can be faked, so tolerate nonsense."""
    try:
        return (_EPOCH + timedelta(seconds=timestamp)).date()
    except OverflowError:
        return _EPOCH.date()
