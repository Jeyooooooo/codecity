"""Runs external commands (git, tokei) with a deadline, isolated from the user's own setup."""

import os
import signal
import subprocess
import time
from collections.abc import Callable, Sequence
from pathlib import Path

from .errors import AnalysisTimeoutError, GitError

# The only transport git may use. Tests change this to clone local fixture repos.
ALLOWED_PROTOCOLS = "https"

POLL_SECONDS = 0.25

# Passed to every git command.
SAFE_CONFIG = (
    "-c", "credential.helper=",  # never use saved credentials: public repos only
    "-c", f"core.hooksPath={os.devnull}",
    "-c", "core.fsmonitor=false",
    "-c", "core.longpaths=true",  # Windows: allow paths over 260 characters
)


class Deadline:
    """One time budget shared by every step of an analysis."""

    def __init__(self, seconds: float) -> None:
        self._end = time.monotonic() + seconds

    def remaining(self) -> float:
        """Seconds left. Raises once the budget is used up."""
        left = self._end - time.monotonic()
        if left <= 0:
            raise AnalysisTimeoutError
        return left

    check = remaining


def _git_env() -> dict[str, str]:
    # Inherited GIT_* variables could point git at another repo or a credential prompt.
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    env.update(
        GIT_TERMINAL_PROMPT="0",
        GIT_ASKPASS="",
        SSH_ASKPASS="",
        # Ignore system and user config. It can define filters (such as Git LFS) that run programs
        # during checkout, and credential helpers that would open private repos.
        GIT_CONFIG_NOSYSTEM="1",
        GIT_CONFIG_GLOBAL=os.devnull,
        GIT_ALLOW_PROTOCOL=ALLOWED_PROTOCOLS,
        LC_ALL="C",  # stable English error messages
    )
    return env


def _kill_tree(process: subprocess.Popen) -> None:
    """Kill a process and its children. Git does its network work in child processes."""
    if os.name == "nt":
        subprocess.run(
            ["taskkill", "/T", "/F", "/PID", str(process.pid)], capture_output=True, check=False
        )
    else:
        try:
            os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    process.kill()  # no effect if it's already gone
    try:
        process.communicate(timeout=5)  # collect the exit status and close the pipes
    except subprocess.TimeoutExpired:
        pass


def run_command(
    command: Sequence[str],
    deadline: Deadline,
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    on_poll: Callable[[], None] | None = None,
) -> tuple[int, bytes, bytes]:
    """Run a command and return (exit code, stdout, stderr).

    `on_poll` runs a few times per second and can raise to abort. However this function is left,
    the process and its children are no longer running.
    """
    deadline.check()
    process = subprocess.Popen(
        command,
        cwd=cwd,
        env=env,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        start_new_session=os.name != "nt",  # own process group, so killpg reaches the children
    )
    try:
        while True:
            try:
                out, err = process.communicate(timeout=min(POLL_SECONDS, deadline.remaining()))
                return process.returncode, out, err
            except subprocess.TimeoutExpired:
                if on_poll:
                    on_poll()
    except BaseException:
        _kill_tree(process)
        raise


def run_git(
    args: Sequence[str],
    deadline: Deadline,
    *,
    cwd: Path | None = None,
    on_poll: Callable[[], None] | None = None,
) -> bytes:
    """Run a git command and return its stdout. Raises GitError if it fails."""
    code, out, err = run_command(
        ["git", *SAFE_CONFIG, *args], deadline, cwd=cwd, env=_git_env(), on_poll=on_poll
    )
    if code != 0:
        raise GitError(err.decode("utf-8", "replace"))
    return out
