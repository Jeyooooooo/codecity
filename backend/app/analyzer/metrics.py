"""Turns line counts and change counts into hotspot scores and summaries."""

import math
from collections import defaultdict
from collections.abc import Iterable, Mapping

from ..schemas import FileNode, Hotspot, LanguageStat, TimelineWeek

TOP_HOTSPOTS = 20


def hotspot_scores(sizes: Mapping[str, tuple[int, int]]) -> dict[str, float]:
    """Score each file from 0 to 1, given {path: (lines, changes)}.

    hotspot = norm_lines * norm_changes, both relative to the highest value in the repo.
    Lines use a log scale so one huge file doesn't push every other score toward zero.
    """
    max_lines = max((lines for lines, _ in sizes.values()), default=0)
    max_changes = max((changes for _, changes in sizes.values()), default=0)
    if max_lines == 0 or max_changes == 0:
        return dict.fromkeys(sizes, 0.0)
    return {
        path: round(math.log1p(lines) / math.log1p(max_lines) * (changes / max_changes), 3)
        for path, (lines, changes) in sizes.items()
    }


def top_hotspots(files: Iterable[FileNode], limit: int = TOP_HOTSPOTS) -> list[Hotspot]:
    """Return the highest scores first. Files that score 0 aren't hotspots, so they're left out."""
    ranked = sorted(
        (file for file in files if file.hotspot > 0),
        key=lambda file: (-file.hotspot, -file.changes, -file.lines, file.path),
    )
    return [
        Hotspot(path=file.path, hotspot=file.hotspot, lines=file.lines, changes=file.changes)
        for file in ranked[:limit]
    ]


def language_stats(files: Iterable[FileNode]) -> list[LanguageStat]:
    """Total lines and files per language, largest first."""
    lines: defaultdict[str, int] = defaultdict(int)
    counts: defaultdict[str, int] = defaultdict(int)
    for file in files:
        lines[file.language] += file.lines
        counts[file.language] += 1
    return [
        LanguageStat(language=language, lines=lines[language], files=counts[language])
        for language in sorted(lines, key=lambda name: (-lines[name], name))
    ]


def timeline(weeks: Mapping[str, int]) -> list[TimelineWeek]:
    return [TimelineWeek(week=week, commits=commits) for week, commits in weeks.items()]
