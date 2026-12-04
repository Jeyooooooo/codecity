"""Assembles the final analysis result."""

from collections.abc import Iterable, Mapping
from datetime import UTC, datetime
from pathlib import Path

from ..config import Settings
from ..schemas import AnalysisResult, DirNode, FileNode, Summary
from .clone import RepoRef, temporary_clone
from .describe import Description, describe_files
from .files import SourceFile, scan_files
from .git import Deadline, run_git
from .history import FileHistory, History, read_author_names, read_history
from .metrics import hotspot_scores, language_stats, timeline, top_hotspots
from .prose import known_people

SHORT_COMMIT_LENGTH = 7


def analyze_repo(
    repo: RepoRef, settings: Settings, deadline: Deadline
) -> tuple[str, AnalysisResult]:
    """Clone a GitHub repo, analyze it, and delete the clone.

    Returns the full commit ID with the result, because the result only has the short one.
    """
    with temporary_clone(
        repo,
        settings.temp_dir,
        depth=settings.history_depth,
        max_mb=settings.max_repo_mb,
        deadline=deadline,
    ) as root:
        return analyze_folder(root, str(repo), settings, deadline)


def analyze_folder(
    root: Path, repo_name: str, settings: Settings, deadline: Deadline
) -> tuple[str, AnalysisResult]:
    """Analyze a git repository that's already on disk."""
    commit = run_git(["rev-parse", "HEAD"], deadline, cwd=root).decode("ascii").strip()
    files = scan_files(root, max_files=settings.max_files, deadline=deadline)
    history = read_history(root, max_commits=settings.history_depth, deadline=deadline)
    names = read_author_names(root, max_commits=settings.history_depth, deadline=deadline)
    descriptions = describe_files(root, files, known_people(names), deadline)
    return commit, build_result(repo_name, commit, files, history, descriptions)


def build_result(
    repo_name: str,
    commit: str,
    files: list[SourceFile],
    history: History,
    descriptions: Mapping[str, Description],
) -> AnalysisResult:
    nodes = _file_nodes(files, history, descriptions)
    return AnalysisResult(
        repo=repo_name,
        commit=commit[:SHORT_COMMIT_LENGTH],
        analyzed_at=datetime.now(UTC).replace(microsecond=0),
        summary=Summary(
            files=len(nodes),
            lines=sum(node.lines for node in nodes),
            commits_analyzed=history.commits,
            languages=language_stats(nodes),
            history_truncated=history.truncated,
        ),
        timeline=timeline(history.weeks),
        tree=build_tree(nodes),
        hotspots=top_hotspots(nodes),
    )


def _file_nodes(
    files: list[SourceFile], history: History, descriptions: Mapping[str, Description]
) -> list[FileNode]:
    # A file missing from the history was last changed before the analyzed commits began,
    # so the oldest analyzed date is the latest it can have been modified.
    unchanged = FileHistory(changes=0, last_modified=history.oldest_commit, contributors=0)
    past = {file.path: history.files.get(file.path, unchanged) for file in files}
    scores = hotspot_scores({file.path: (file.lines, past[file.path].changes) for file in files})

    nodes = []
    for file in files:
        path = _printable(file.path)
        nodes.append(
            FileNode(
                name=path.rpartition("/")[2],
                path=path,
                language=file.language,
                lines=file.lines,
                changes=past[file.path].changes,
                last_modified=past[file.path].last_modified,
                contributors=past[file.path].contributors,
                hotspot=scores[file.path],
                description=descriptions[file.path].text,
                defines=descriptions[file.path].defines,
                uses=descriptions[file.path].uses,
            )
        )
    return nodes


def _printable(path: str) -> str:
    """Replace bytes that aren't valid UTF-8, because JSON can't hold them."""
    return path.encode("utf-8", "surrogateescape").decode("utf-8", "replace")


def build_tree(nodes: Iterable[FileNode]) -> DirNode:
    """Nest files under their folders. Within a folder, subfolders come first, then files."""
    root = DirNode(name="root", path="", children=[])
    folders = {"": root}

    def folder_at(path: str) -> DirNode:
        if path not in folders:
            parent, _, name = path.rpartition("/")
            folders[path] = DirNode(name=name, path=path, children=[])
            folder_at(parent).children.append(folders[path])
        return folders[path]

    for node in nodes:
        folder_at(node.path.rpartition("/")[0]).children.append(node)
    for folder in folders.values():
        folder.children.sort(key=lambda child: (child.type == "file", child.name))
    return root
