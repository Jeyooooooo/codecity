"""Hotspot scoring and summaries."""

import math
from datetime import date

import pytest

from app.analyzer.metrics import hotspot_scores, language_stats, top_hotspots
from app.schemas import FileNode


def node(path, *, lines=10, changes=1, hotspot=0.5, language="Python"):
    return FileNode(
        name=path,
        path=path,
        language=language,
        lines=lines,
        changes=changes,
        last_modified=date(2026, 1, 1),
        contributors=1,
        hotspot=hotspot,
    )


def test_hotspot_is_log_lines_times_changes():
    scores = hotspot_scores({"big": (1000, 10), "small": (10, 5), "still": (1000, 0)})
    assert scores["big"] == 1.0
    assert scores["small"] == pytest.approx(math.log(11) / math.log(1001) * 0.5, abs=0.001)
    assert scores["still"] == 0.0


def test_one_huge_file_does_not_flatten_the_rest():
    scores = hotspot_scores({"huge": (100_000, 1), "normal": (300, 10)})
    assert scores["normal"] > 0.4  # with linear scaling this would be 0.003
    assert scores["normal"] > scores["huge"]


@pytest.mark.parametrize("sizes", [{}, {"a": (0, 5)}, {"a": (5, 0)}])
def test_hotspot_handles_zero_maximums(sizes):
    assert hotspot_scores(sizes) == dict.fromkeys(sizes, 0.0)


def test_top_hotspots_ranks_limits_and_drops_zeros():
    files = [node(f"f{n:02}", hotspot=n / 100) for n in range(30)]
    ranked = top_hotspots(files)
    assert [item.path for item in ranked] == [f"f{n:02}" for n in range(29, 9, -1)]
    assert top_hotspots([node("quiet", hotspot=0)]) == []


def test_language_stats():
    files = [
        node("a.py", lines=5),
        node("b.py", lines=5),
        node("c.ts", lines=50, language="TypeScript"),
    ]
    assert [(s.language, s.lines, s.files) for s in language_stats(files)] == [
        ("TypeScript", 50, 1),
        ("Python", 10, 2),
    ]
