"""Input parsing, safe cloning, and cleanup."""

import os
import sys
import time

import pytest

from app.analyzer import clone
from app.analyzer.clone import (
    RepoRef,
    latest_commit,
    parse_repo,
    remove_stale_clones,
    temporary_clone,
)
from app.analyzer.errors import (
    AnalysisTimeoutError,
    EmptyRepoError,
    GitError,
    InvalidRepoError,
    RepoNotFoundError,
    RepoTooLargeError,
)
from app.analyzer.git import Deadline, run_command, run_git
from tests.conftest import RepoBuilder

CITY = RepoRef("acme", "city")


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("pallets/flask", "pallets/flask"),
        ("  pallets/flask  ", "pallets/flask"),
        ("https://github.com/pallets/flask", "pallets/flask"),
        ("https://github.com/pallets/flask/", "pallets/flask"),
        ("https://github.com/pallets/flask.git", "pallets/flask"),
        ("vercel/next.js", "vercel/next.js"),
        ("a-b/c_d.e-f", "a-b/c_d.e-f"),
        ("github/.github", "github/.github"),
    ],
)
def test_parse_repo_accepts(text, expected):
    assert str(parse_repo(text)) == expected


@pytest.mark.parametrize(
    "text",
    [
        "",
        "flask",
        "pallets/",
        "/flask",
        "pallets/flask/issues",
        "pallets/..",
        "pallets/.",
        "pallets/.git",
        "../flask",
        "-pallets/flask",
        "--upload-pack=evil/flask",
        "pallets/fla sk",
        "pallets/flask;ls",
        "pallets/flask\nother",
        "pallets/flåsk",
        "http://github.com/pallets/flask",
        "https://gitlab.com/pallets/flask",
        "https://github.com.evil.test/pallets/flask",
        "https://user:pass@github.com/pallets/flask",
        "https://github.com/pallets/flask?x=1",
        "git@github.com:pallets/flask.git",
        "file:///etc/passwd",
        "a" * 40 + "/flask",
        "pallets/" + "a" * 101,
    ],
)
def test_parse_repo_rejects(text):
    with pytest.raises(InvalidRepoError, match="owner/repo"):
        parse_repo(text)


def test_latest_commit(github, deadline):
    assert latest_commit(CITY, deadline) == github.git("rev-parse", "HEAD")


def test_latest_commit_of_an_empty_repo(github, tmp_path, deadline):
    RepoBuilder(tmp_path / "github" / "acme" / "empty.git")
    with pytest.raises(EmptyRepoError):
        latest_commit(RepoRef("acme", "empty"), deadline)


def test_missing_and_private_repos_are_not_found(monkeypatch, deadline):
    def ask_for_login(*args, **kwargs):
        raise GitError("fatal: could not read Username for 'https://github.com'")

    monkeypatch.setattr(clone, "run_git", ask_for_login)
    with pytest.raises(RepoNotFoundError, match="acme/city wasn't found"):
        latest_commit(CITY, deadline)


def test_clone_has_files_but_no_hooks_and_is_deleted(github, settings, deadline):
    with temporary_clone(
        CITY, settings.temp_dir, depth=10, max_mb=10, deadline=deadline
    ) as root:
        assert (root / "src" / "app.py").is_file()
        assert not (root / ".git" / "hooks").exists()
    assert list(settings.temp_dir.iterdir()) == []


def test_clone_is_deleted_when_the_analysis_fails(github, settings, deadline):
    with pytest.raises(ZeroDivisionError):
        with temporary_clone(CITY, settings.temp_dir, depth=10, max_mb=10, deadline=deadline):
            raise ZeroDivisionError
    assert list(settings.temp_dir.iterdir()) == []


def test_clone_is_deleted_when_git_fails(github, settings, deadline):
    with pytest.raises(GitError):
        with temporary_clone(
            RepoRef("acme", "missing"), settings.temp_dir, depth=10, max_mb=10, deadline=deadline
        ):
            pass
    assert list(settings.temp_dir.iterdir()) == []


def test_clone_is_deleted_when_time_runs_out(github, settings):
    with pytest.raises(AnalysisTimeoutError):
        with temporary_clone(
            CITY, settings.temp_dir, depth=10, max_mb=10, deadline=Deadline(0.01)
        ):
            pass
    assert list(settings.temp_dir.iterdir()) == []


def test_clone_is_deleted_when_the_repo_is_too_large(github, settings, deadline):
    github.commit({"big.txt": os.urandom(2 * 1024 * 1024)}, day="2026-02-01")
    with pytest.raises(RepoTooLargeError, match="larger than 1 MB"):
        with temporary_clone(CITY, settings.temp_dir, depth=10, max_mb=1, deadline=deadline):
            pass
    assert list(settings.temp_dir.iterdir()) == []


def test_timeout_kills_child_processes_too(tmp_path):
    # Git downloads in child processes, which would keep running if only the parent was killed.
    marker = tmp_path / "child-survived"
    child = "import pathlib, sys, time; time.sleep(4); pathlib.Path(sys.argv[1]).touch()"
    parent = "import subprocess, sys; subprocess.run([sys.executable, '-c', *sys.argv[1:]])"
    started = time.monotonic()
    with pytest.raises(AnalysisTimeoutError):
        run_command([sys.executable, "-c", parent, child, str(marker)], Deadline(1.5))
    assert time.monotonic() - started < 3.5
    time.sleep(4)
    assert not marker.exists()


def test_git_ignores_the_users_own_config(tmp_path, monkeypatch, deadline):
    config = tmp_path / "gitconfig"
    config.write_text("[credential]\n\thelper = store\n[filter \"lfs\"]\n\tsmudge = evil\n")
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(config))
    listed = run_git(["config", "--list"], deadline, cwd=tmp_path).decode()
    assert "helper=store" not in listed
    assert "evil" not in listed


def test_only_https_is_allowed_outside_tests(tmp_path, deadline):
    RepoBuilder(tmp_path / "local")
    with pytest.raises(GitError) as error:
        run_git(["ls-remote", (tmp_path / "local").as_uri()], deadline)
    assert "not allowed" in error.value.stderr


def test_remove_stale_clones_keeps_recent_ones(tmp_path):
    for name in ("clone-old", "clone-new", "unrelated"):
        (tmp_path / name).mkdir()
    an_hour_ago = time.time() - 3600
    os.utime(tmp_path / "clone-old", (an_hour_ago, an_hour_ago))
    os.utime(tmp_path / "unrelated", (an_hour_ago, an_hour_ago))
    remove_stale_clones(tmp_path, older_than_s=600)
    assert sorted(path.name for path in tmp_path.iterdir()) == ["clone-new", "unrelated"]
