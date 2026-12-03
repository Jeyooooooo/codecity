"""The assembled result has exactly the JSON shape the frontend relies on."""

import json
import re
from dataclasses import replace

import pytest

from app.analyzer.build import analyze_folder, analyze_repo
from app.analyzer.clone import RepoRef
from app.analyzer.errors import RepoTooLargeError
from tests.conftest import ALICE, BOB

CITY = RepoRef("acme", "city")


def test_result_matches_the_documented_schema(github, settings, deadline):
    commit, result = analyze_repo(CITY, settings, deadline)
    data = json.loads(result.model_dump_json(by_alias=True))

    assert commit == github.git("rev-parse", "HEAD")
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", data.pop("analyzedAt"))
    app_file = {
        "name": "app.py",
        "path": "src/app.py",
        "type": "file",
        "language": "Python",
        "lines": 5,
        "changes": 3,
        "lastModified": "2026-01-20",
        "contributors": 2,
        "hotspot": 1.0,
    }
    readme = {
        "name": "README.md",
        "path": "README.md",
        "type": "file",
        "language": "Markdown",
        "lines": 1,
        "changes": 1,
        "lastModified": "2026-01-05",
        "contributors": 1,
        "hotspot": 0.129,  # log(2) / log(6) * (1 / 3)
    }
    assert data == {
        "repo": "acme/city",
        "commit": commit[:7],
        "summary": {
            "files": 2,
            "lines": 6,
            "commitsAnalyzed": 3,
            "languages": [
                {"language": "Python", "lines": 5, "files": 1},
                {"language": "Markdown", "lines": 1, "files": 1},
            ],
            "historyTruncated": False,
        },
        "timeline": [{"week": "2026-W02", "commits": 2}, {"week": "2026-W04", "commits": 1}],
        "tree": {
            "name": "root",
            "path": "",
            "type": "dir",
            "children": [
                {"name": "src", "path": "src", "type": "dir", "children": [app_file]},
                readme,
            ],
        },
        "hotspots": [
            {"path": "src/app.py", "hotspot": 1.0, "lines": 5, "changes": 3},
            {"path": "README.md", "hotspot": 0.129, "lines": 1, "changes": 1},
        ],
    }


def test_truncated_history(github, settings, deadline):
    _, result = analyze_repo(CITY, replace(settings, history_depth=2), deadline)
    assert result.summary.history_truncated is True
    assert result.summary.commits_analyzed == 2
    readme = result.tree.children[1]
    # Not changed in the two analyzed commits, so it gets the date where they begin.
    assert (readme.changes, readme.contributors, readme.hotspot) == (0, 0, 0)
    assert readme.last_modified.isoformat() == "2026-01-06"


def test_names_and_emails_are_never_in_the_result(github, settings, deadline):
    _, result = analyze_repo(CITY, settings, deadline)
    text = result.model_dump_json(by_alias=True)
    for secret in ("Secret Name", ALICE, BOB, "example.test"):
        assert secret not in text


def test_clone_is_deleted_when_there_are_too_many_files(github, settings, deadline):
    with pytest.raises(RepoTooLargeError):
        analyze_repo(CITY, replace(settings, max_files=1), deadline)
    assert list(settings.temp_dir.iterdir()) == []


def test_repo_with_no_countable_files(repo, settings, deadline):
    repo.commit({"logo.png": b"\x89PNG\0"}, day="2026-01-05")
    _, result = analyze_folder(repo.root, "acme/logo", settings, deadline)
    assert result.summary.files == 0
    assert result.tree.children == []
    assert result.hotspots == []
