"""Repository input parsing, latest-commit lookup, and safe temporary clones."""

import logging
import os
import re
import shutil
import stat
import tempfile
import time
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from .errors import EmptyRepoError, GitError, InvalidRepoError, RepoNotFoundError, RepoTooLargeError
from .git import Deadline, run_git

logger = logging.getLogger(__name__)

# Tests point this at a folder of local fixture repos.
GITHUB_URL = "https://github.com"

CLONE_PREFIX = "clone-"

_REPO_PATTERN = re.compile(
    r"(?:https://github\.com/)?"
    r"(?P<owner>[A-Za-z0-9][A-Za-z0-9-]{0,38})"
    r"/(?P<name>[A-Za-z0-9._-]{1,100}?)"
    r"(?:\.git)?/?"
)


@dataclass(frozen=True)
class RepoRef:
    owner: str
    name: str

    def __str__(self) -> str:
        return f"{self.owner}/{self.name}"

    @property
    def clone_url(self) -> str:
        return f"{GITHUB_URL}/{self.owner}/{self.name}.git"


def parse_repo(text: str) -> RepoRef:
    """Accept "owner/name" or "https://github.com/owner/name(.git)" and nothing else."""
    match = _REPO_PATTERN.fullmatch(text.strip())
    if not match or match["name"] in {".", "..", ".git"}:
        raise InvalidRepoError(
            "That isn't a GitHub repository. "
            "Use owner/repo or a URL like https://github.com/owner/repo."
        )
    return RepoRef(match["owner"], match["name"])


def latest_commit(repo: RepoRef, deadline: Deadline) -> str:
    """Return the full commit ID of the default branch without downloading the repo."""
    try:
        output = run_git(["ls-remote", "--", repo.clone_url, "HEAD"], deadline)
    except GitError as error:
        # GitHub answers the same way for missing and private repos: it asks for a login.
        if re.search(r"not found|could not read Username|Authentication failed", error.stderr):
            raise RepoNotFoundError(
                f"{repo} wasn't found. Check the spelling, and make sure the repository is public."
            ) from error
        raise
    if not output.strip():
        raise EmptyRepoError(f"{repo} has no commits yet, so there's nothing to show.")
    return output.split()[0].decode("ascii")


@contextmanager
def temporary_clone(
    repo: RepoRef, temp_dir: Path, *, depth: int, max_mb: int, deadline: Deadline
) -> Iterator[Path]:
    """Shallow-clone a repo, yield its folder, and always delete it afterwards."""
    temp_dir.mkdir(parents=True, exist_ok=True)
    workspace = Path(tempfile.mkdtemp(prefix=CLONE_PREFIX, dir=temp_dir))
    try:
        target = workspace / "repo"

        def check_size() -> None:
            # Counts the downloaded history plus the checked-out files.
            if _folder_size(workspace) > max_mb * 1024 * 1024:
                raise RepoTooLargeError(
                    f"This repository is larger than {max_mb} MB, so it can't be analyzed here. "
                    "Try a smaller repository or one from the showcase."
                )

        run_git(
            [
                "clone",
                "--quiet",
                "--depth", str(depth),
                "--single-branch",
                "--no-tags",
                "--no-recurse-submodules",
                "--template=",  # an empty template means no hook files are created
                "--",
                repo.clone_url,
                str(target),
            ],
            deadline,
            on_poll=check_size,
        )
        check_size()  # small repos can finish before the first poll
        yield target
    finally:
        _delete_folder(workspace)


def remove_stale_clones(temp_dir: Path, older_than_s: float) -> None:
    """Delete clones left behind by a server that was killed before it could clean up."""
    cutoff = time.time() - older_than_s
    for folder in temp_dir.glob(f"{CLONE_PREFIX}*"):
        try:
            is_stale = folder.stat().st_mtime < cutoff
        except FileNotFoundError:
            continue
        if is_stale:
            _delete_folder(folder)


def _folder_size(folder: Path) -> int:
    total = 0
    for root, _, names in os.walk(folder):
        for name in names:
            try:
                total += os.lstat(os.path.join(root, name)).st_size
            except OSError:
                pass  # git renames and deletes temporary files while we look
    return total


def _delete_folder(folder: Path) -> None:
    def make_writable_and_retry(function, path, error) -> None:
        # Git marks its object files read-only, which blocks deletion on Windows.
        if function not in (os.unlink, os.rmdir):
            raise error
        os.chmod(path, stat.S_IRWXU)
        function(path)

    # Windows can hold files open for a moment after a process is killed, so retry briefly.
    for attempt in range(10):
        try:
            shutil.rmtree(folder, onexc=make_writable_and_retry)
            return
        except FileNotFoundError:
            if not folder.exists():
                return
        except OSError:
            pass
        time.sleep(0.1 * (attempt + 1))
    logger.error("Could not delete temporary clone %s", folder)
