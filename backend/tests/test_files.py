"""Skip rules, binary detection, line counting, and language detection."""

import json

import pytest

from app.analyzer import files
from app.analyzer.errors import AnalysisTimeoutError, RepoTooLargeError
from app.analyzer.files import (
    SourceFile,
    count_lines,
    detect_language,
    is_binary,
    parse_tokei,
    scan_files,
    walk_source_files,
)
from app.analyzer.git import Deadline


@pytest.fixture(autouse=True)
def no_tokei(monkeypatch):
    """Use the Python counter, so results don't depend on what's installed."""
    monkeypatch.setattr(files.shutil, "which", lambda _: None)


def write(root, path, content=b"x\n"):
    target = root / path
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(content)
    return target


def test_skip_rules(tmp_path):
    kept = ["src/main.py", "src/builder/build.py", "distance.js", "app.js", ".github/ci.yml"]
    skipped = [
        ".git/config",
        "node_modules/a/index.js",
        "packages/web/node_modules/b.js",
        "vendor/lib.go",
        "dist/app.js",
        "build/out.js",
        ".next/server.js",
        "src/__pycache__/main.py",
        "package-lock.json",
        "web/yarn.lock",
        "poetry.lock",
        "Cargo.lock",
        "app.min.js",
        "css/Site.MIN.css",
        "logo.png",
    ]
    for path in kept + skipped:
        write(tmp_path, path)
    assert sorted(walk_source_files(tmp_path)) == sorted(kept)


def test_symlinks_are_skipped(tmp_path):
    secret = write(tmp_path, "outside/secret.txt")
    root = tmp_path / "repo"
    write(root, "real.txt")
    try:
        (root / "link.txt").symlink_to(secret)
        (root / "linked").symlink_to(secret.parent, target_is_directory=True)
    except OSError:
        pytest.skip("this account can't create symlinks on Windows")
    assert list(walk_source_files(root)) == ["real.txt"]


def test_extremely_deep_folders_are_skipped(tmp_path, monkeypatch):
    monkeypatch.setattr(files, "MAX_FOLDER_DEPTH", 2)
    write(tmp_path, "a/b/kept.py")
    write(tmp_path, "a/b/c/skipped.py")
    assert list(walk_source_files(tmp_path)) == ["a/b/kept.py"]


@pytest.mark.parametrize(
    ("name", "content", "expected"),
    [
        ("text.txt", b"hello\n", False),
        ("empty.txt", b"", False),
        ("utf8.txt", "héllo ✓\n".encode(), False),
        ("null-bytes.txt", b"abc\0def", True),
        ("no-extension", b"\x7fELF\0\0", True),
        ("photo.PNG", b"text with an image extension", True),
    ],
)
def test_is_binary(tmp_path, name, content, expected):
    assert is_binary(write(tmp_path, name, content)) is expected


@pytest.mark.parametrize(
    ("content", "expected"),
    [
        (b"", 0),
        (b"one", 1),
        (b"one\ntwo\n", 2),
        (b"one\n\n  \n\t\ntwo\n", 2),
        (b"one\r\n\r\ntwo\r\n", 2),
        (b"\xff\xfe not utf-8\nstill counted\n", 2),
    ],
)
def test_count_lines_ignores_blank_lines(tmp_path, content, expected):
    assert count_lines(write(tmp_path, "file.txt", content)) == expected


@pytest.mark.parametrize(
    ("path", "expected"),
    [
        ("src/app.py", "Python"),
        ("src/App.TSX", "TypeScript"),
        ("types/index.d.ts", "TypeScript"),
        ("docker/Dockerfile", "Dockerfile"),
        ("CMakeLists.txt", "CMake"),
        ("notes.txt", "Text"),
        ("LICENSE", "Other"),
        (".gitignore", "Other"),
        ("data.unknown", "Other"),
    ],
)
def test_detect_language(path, expected):
    assert detect_language(path) == expected


def test_scan_files(tmp_path, deadline):
    write(tmp_path, "b.py", b"one\n\ntwo\n")
    write(tmp_path, "a/empty.py", b"")
    assert scan_files(tmp_path, max_files=2, deadline=deadline) == [
        SourceFile("a/empty.py", "Python", 0),
        SourceFile("b.py", "Python", 2),
    ]


def test_file_limit_counts_only_kept_files(tmp_path, deadline):
    for name in ("a.py", "b.py", "c.png", "node_modules/d.js"):
        write(tmp_path, name)
    assert len(scan_files(tmp_path, max_files=2, deadline=deadline)) == 2
    with pytest.raises(RepoTooLargeError, match="more than 1 files"):
        scan_files(tmp_path, max_files=1, deadline=deadline)


def test_scan_stops_when_time_runs_out(tmp_path):
    write(tmp_path, "a.py")
    with pytest.raises(AnalysisTimeoutError):
        scan_files(tmp_path, max_files=10, deadline=Deadline(0))


def tokei_report(root):
    """A report in the shape tokei 12 documents for `--output json --files`."""
    return {
        "Markdown": {
            "reports": [
                {
                    "name": str(root / "docs" / "guide.md"),
                    "stats": {
                        "blanks": 1,
                        "code": 0,
                        "comments": 4,
                        "blobs": {"Python": {"blanks": 0, "code": 3, "comments": 1, "blobs": {}}},
                    },
                }
            ]
        }
    }


def test_parse_tokei_adds_code_comments_and_embedded_code(tmp_path):
    assert parse_tokei(tokei_report(tmp_path), tmp_path) == {"docs/guide.md": 8}


@pytest.mark.parametrize(
    ("exit_code", "make_output", "guide_lines"),
    [
        (0, lambda root: json.dumps(tokei_report(root)), 8),
        (1, lambda root: "", 1),
        (0, lambda root: "not json", 1),
        (0, lambda root: '{"Python": {"surprise": true}}', 1),
    ],
    ids=["works", "fails", "not-json", "unknown-format"],
)
def test_python_counter_fills_in_for_tokei(
    tmp_path, deadline, monkeypatch, exit_code, make_output, guide_lines
):
    write(tmp_path, "docs/guide.md")
    write(tmp_path, "other.unknown", b"one\ntwo\n")
    output = make_output(tmp_path).encode()
    monkeypatch.setattr(files.shutil, "which", lambda _: "tokei")
    monkeypatch.setattr(files, "run_command", lambda *a, **k: (exit_code, output, b""))
    lines = {f.path: f.lines for f in scan_files(tmp_path, max_files=9, deadline=deadline)}
    assert lines == {"docs/guide.md": guide_lines, "other.unknown": 2}
