"""Git log parsing, checked against real git output."""

from datetime import date

from app.analyzer.clone import RepoRef, temporary_clone
from app.analyzer.history import FileHistory, parse_log, read_history
from tests.conftest import ALICE, BOB

LONG_TEXT = "".join(f"line {number}\n" for number in range(30))


def test_changes_dates_and_contributors(repo, deadline):
    repo.commit({"a.py": "1\n", "b.py": "1\n"}, email=ALICE, day="2026-01-05")
    repo.commit({"a.py": "2\n"}, email=BOB, day="2026-01-06")
    repo.commit({"a.py": "3\n"}, email=ALICE.upper(), day="2026-01-20")

    history = read_history(repo.root, max_commits=100, deadline=deadline)

    assert history.files == {
        "a.py": FileHistory(changes=3, last_modified=date(2026, 1, 20), contributors=2),
        "b.py": FileHistory(changes=1, last_modified=date(2026, 1, 5), contributors=1),
    }
    assert history.weeks == {"2026-W02": 2, "2026-W04": 1}
    assert history.commits == 3
    assert history.oldest_commit == date(2026, 1, 5)
    assert history.truncated is False


def test_weeks_use_the_iso_year(repo, deadline):
    repo.commit({"a.py": "1\n"}, day="2027-01-01")  # a Friday in the last week of ISO year 2026
    history = read_history(repo.root, max_commits=100, deadline=deadline)
    assert history.weeks == {"2026-W53": 1}


def test_unusual_file_names(repo, deadline):
    names = {"with space.py", "ünïcode ✓.py", "{a = b}.py"}
    repo.commit(dict.fromkeys(names, "x\n"), day="2026-01-05")
    history = read_history(repo.root, max_commits=100, deadline=deadline)
    assert set(history.files) == names


def test_file_names_that_look_like_git_output():
    # Windows can't create these files, so this uses the raw log format.
    names = ["commit:c9 0 x@x.test", "{a => b}.py", "tab\there.py", "new\nline.py"]
    log = "\0".join(["commit:c1 1767614400 a@x.test", *(f"1\t0\t{name}" for name in names), ""])
    history = parse_log(log, shallow_commits=frozenset(), max_commits=10)
    assert history.commits == 1
    assert set(history.files) == set(names)


def test_renamed_files_keep_their_history(repo, deadline):
    repo.commit({"old.py": LONG_TEXT}, day="2026-01-05")
    repo.commit({"old.py": LONG_TEXT + "more\n"}, email=BOB, day="2026-01-06")
    (repo.root / "src").mkdir()
    repo.git("mv", "old.py", "src/new.py")
    repo.commit({}, day="2026-01-07")
    repo.git("mv", "src/new.py", "src/newest.py")
    repo.commit({}, day="2026-01-08")

    history = read_history(repo.root, max_commits=100, deadline=deadline)

    assert history.files == {
        "src/newest.py": FileHistory(changes=4, last_modified=date(2026, 1, 8), contributors=2)
    }


def test_files_that_swap_names_in_one_commit():
    log = "\0".join(
        [
            "commit:c2 1767700800 a@x.test", "\n0\t0\t", "a.py", "b.py", "0\t0\t", "b.py", "a.py",
            "commit:c1 1767614400 a@x.test", "\n1\t0\ta.py",
        ]
    )  # fmt: skip
    history = parse_log(log, shallow_commits=frozenset(), max_commits=10)
    assert {path: file.changes for path, file in history.files.items()} == {"b.py": 2, "a.py": 1}


def test_merge_commits_count_as_commits_but_not_as_changes(repo, deadline):
    repo.commit({"a.py": "1\n"}, day="2026-01-05")
    repo.git("checkout", "--quiet", "-b", "feature")
    repo.commit({"b.py": "1\n"}, day="2026-01-06")
    repo.git("checkout", "--quiet", "main")
    repo.git("merge", "--quiet", "--no-ff", "-m", "merge", "feature", day="2026-01-07")

    history = read_history(repo.root, max_commits=100, deadline=deadline)

    assert history.commits == 3
    assert {path: file.changes for path, file in history.files.items()} == {"a.py": 1, "b.py": 1}


def test_commit_limit(repo, deadline):
    for day in range(1, 6):
        repo.commit({"a.py": f"{day}\n"}, day=f"2026-01-0{day}")

    limited = read_history(repo.root, max_commits=4, deadline=deadline)
    assert (limited.commits, limited.truncated) == (4, True)
    assert limited.files["a.py"].changes == 4
    assert limited.oldest_commit == date(2026, 1, 2)

    complete = read_history(repo.root, max_commits=5, deadline=deadline)
    assert (complete.commits, complete.truncated) == (5, False)


def test_shallow_clone_does_not_invent_changes(github, settings, deadline):
    with temporary_clone(
        RepoRef("acme", "city"), settings.temp_dir, depth=2, max_mb=10, deadline=deadline
    ) as root:
        history = read_history(root, max_commits=2, deadline=deadline)

    # The older commit has no parent in the clone, so git reports it as adding every file.
    assert history.commits == 2
    assert history.truncated is True
    assert history.files == {
        "src/app.py": FileHistory(changes=1, last_modified=date(2026, 1, 20), contributors=1)
    }


def test_nonsense_commit_dates_do_not_crash():
    log = f"commit:c1 {10**15} a@x.test\0\n1\t0\ta.py\0"
    history = parse_log(log, shallow_commits=frozenset(), max_commits=10)
    assert history.files["a.py"].last_modified == date(1970, 1, 1)
