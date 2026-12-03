"""Errors the analyzer can raise. Messages are shown to users, so they say what to do next."""


class AnalysisError(Exception):
    """Base class. Anything else escaping the analyzer is a bug."""


class InvalidRepoError(AnalysisError):
    pass


class RepoNotFoundError(AnalysisError):
    pass


class EmptyRepoError(AnalysisError):
    pass


class RepoTooLargeError(AnalysisError):
    pass


class AnalysisTimeoutError(AnalysisError):
    def __init__(self) -> None:
        super().__init__(
            "The analysis took too long and was stopped. "
            "Try a smaller repository or one from the showcase."
        )


class GitError(AnalysisError):
    """A git command failed. `stderr` is for our own checks and never shown to users."""

    def __init__(self, stderr: str = "") -> None:
        super().__init__("GitHub couldn't be reached or the download failed. Try again in a minute.")
        self.stderr = stderr
