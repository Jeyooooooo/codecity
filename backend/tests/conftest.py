"""Shared fixtures: small git repos built in temp folders, and a local stand-in for GitHub."""

import os
import subprocess
from pathlib import Path

import pytest

from app.analyzer import clone, git
from app.analyzer.git import Deadline
from app.config import Settings

ALICE = "alice@example.test"
BOB = "bob@example.test"


class RepoBuilder:
    """Creates a real git repo, one commit at a time."""

    def __init__(self, root: Path) -> None:
        self.root = root
        root.mkdir(parents=True)
        self.git("init", "--quiet", "--initial-branch=main")

    def git(self, *args: str, email: str = ALICE, day: str = "2026-01-05") -> str:
        env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
        env.update(
            GIT_CONFIG_NOSYSTEM="1",
            GIT_CONFIG_GLOBAL=os.devnull,
            GIT_AUTHOR_NAME="Secret Name",
            GIT_AUTHOR_EMAIL=email,
            GIT_AUTHOR_DATE=f"{day}T12:00:00Z",
            GIT_COMMITTER_NAME="Secret Name",
            GIT_COMMITTER_EMAIL=email,
            GIT_COMMITTER_DATE=f"{day}T12:00:00Z",
        )
        result = subprocess.run(
            ["git", *args], cwd=self.root, env=env, check=True, capture_output=True, text=True
        )
        return result.stdout.strip()

    def write(self, path: str, content: str | bytes) -> None:
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content.encode() if isinstance(content, str) else content)

    def commit(self, files: dict[str, str | bytes], *, email: str = ALICE, day: str) -> str:
        for path, content in files.items():
            self.write(path, content)
        self.git("add", "--all")
        self.git("commit", "--quiet", "--message", "change", email=email, day=day)
        return self.git("rev-parse", "HEAD")


@pytest.fixture
def deadline() -> Deadline:
    return Deadline(60)


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(cache_dir=tmp_path / "cache", temp_dir=tmp_path / "clones")


@pytest.fixture
def repo(tmp_path: Path) -> RepoBuilder:
    return RepoBuilder(tmp_path / "repo")


@pytest.fixture
def github(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> RepoBuilder:
    """A repo that the app sees as https://github.com/acme/city, with three commits."""
    monkeypatch.setattr(clone, "GITHUB_URL", (tmp_path / "github").as_uri())
    monkeypatch.setattr(git, "ALLOWED_PROTOCOLS", "file")
    builder = RepoBuilder(tmp_path / "github" / "acme" / "city.git")
    builder.commit({"src/app.py": "a\nb\nc\n", "README.md": "# City\n"}, day="2026-01-05")
    builder.commit({"src/app.py": "a\nb\nc\nd\n"}, email=BOB, day="2026-01-06")
    builder.commit({"src/app.py": "a\nb\nc\nd\ne\n"}, day="2026-01-20")
    return builder
