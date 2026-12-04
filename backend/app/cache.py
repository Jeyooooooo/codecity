"""Stores finished analyses as JSON files, one per repo, named owner__name@commit.v2.json."""

import logging
import os
import tempfile
from pathlib import Path

from pydantic import ValidationError

from .analyzer.clone import RepoRef
from .schemas import AnalysisResult

logger = logging.getLogger(__name__)

# Raise this when the analysis changes, so results from before aren't used anymore.
ANALYSIS_VERSION = 2


class AnalysisCache:
    def __init__(self, folder: Path) -> None:
        self._folder = folder

    @staticmethod
    def _prefix(repo: RepoRef) -> str:
        # GitHub names ignore case. Owners can't contain "_", so "__" is an unambiguous separator.
        return f"{repo.owner}__{repo.name}@".lower()

    def _path(self, repo: RepoRef, commit: str) -> Path:
        return self._folder / f"{self._prefix(repo)}{commit}.v{ANALYSIS_VERSION}.json"

    def get(self, repo: RepoRef, commit: str) -> AnalysisResult | None:
        try:
            return AnalysisResult.model_validate_json(self._path(repo, commit).read_bytes())
        except FileNotFoundError:
            return None
        except ValidationError:
            return None  # damaged, or written before a schema change: analyze again

    def put(self, repo: RepoRef, commit: str, result: AnalysisResult) -> None:
        """Save a result and drop the repo's older ones. A full disk must not fail the request."""
        try:
            self._folder.mkdir(parents=True, exist_ok=True)
            target = self._path(repo, commit)
            # Write to a temporary file first, so a reader never sees half a file.
            handle, temp_name = tempfile.mkstemp(dir=self._folder, suffix=".tmp")
            try:
                with os.fdopen(handle, "w", encoding="utf-8") as file:
                    file.write(result.model_dump_json(by_alias=True))
                os.replace(temp_name, target)
            except BaseException:
                Path(temp_name).unlink(missing_ok=True)
                raise
            for old in self._folder.glob(f"{self._prefix(repo)}*.json"):
                if old != target:
                    old.unlink(missing_ok=True)
        except OSError:
            logger.exception("Could not cache the analysis of %s", repo)
