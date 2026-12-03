"""Analyze one public GitHub repo and write the result to a JSON file.

Usage (from the backend folder):
    python scripts/analyze_repo.py owner/name --out path.json
"""

import argparse
import sys
from pathlib import Path

# Lets this script import the app package when it's run directly.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.analyzer.build import analyze_repo
from app.analyzer.clone import latest_commit, parse_repo
from app.analyzer.errors import AnalysisError, GitError
from app.analyzer.git import Deadline
from app.config import load_settings


def main() -> int:
    parser = argparse.ArgumentParser(description="Analyze one public GitHub repository.")
    parser.add_argument("repo", help="owner/name or a GitHub URL")
    parser.add_argument("--out", type=Path, required=True, help="JSON file to write")
    args = parser.parse_args()

    settings = load_settings()
    deadline = Deadline(settings.analysis_timeout_s)
    try:
        repo = parse_repo(args.repo)
        latest_commit(repo, deadline)  # gives clear errors for missing, private, and empty repos
        _, result = analyze_repo(repo, settings, deadline)
    except AnalysisError as error:
        print(f"Error: {error}", file=sys.stderr)
        if isinstance(error, GitError):
            print(error.stderr.strip(), file=sys.stderr)
        return 1

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(result.model_dump_json(by_alias=True), encoding="utf-8")
    print(
        f"{result.repo}@{result.commit}: {result.summary.files} files, "
        f"{result.summary.lines} lines, {result.summary.commits_analyzed} commits. "
        f"Wrote {args.out}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
