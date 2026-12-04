"""Routes, status codes, caching, rate limiting, CORS, and settings."""

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app import main
from app.analyzer import errors
from app.analyzer.clone import RepoRef
from app.cache import AnalysisCache
from app.config import Settings, load_settings
from app.main import create_app
from app.ratelimit import RateLimiter


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as client:
        yield client


@pytest.fixture
def analysis_count(monkeypatch):
    """Counts how often the app really analyzes a repo instead of using the cache."""
    calls = []
    real = main.analyze_repo

    def counted(*args):
        calls.append(args)
        return real(*args)

    monkeypatch.setattr(main, "analyze_repo", counted)
    return calls


def test_health(client):
    response = client.get("/api/health")
    assert (response.status_code, response.json()) == (200, {"status": "ok"})


def test_both_routes_share_the_cache(client, github, analysis_count):
    first = client.post("/api/analyze", json={"repo": "acme/city"})
    second = client.get("/api/analyze/acme/city")
    third = client.get("/api/analyze/ACME/City")
    assert first.status_code == 200
    assert first.json()["summary"]["files"] == 2
    assert first.json() == second.json() == third.json()
    assert len(analysis_count) == 1


def test_a_new_commit_is_analyzed_again(client, github, settings, analysis_count):
    before = client.get("/api/analyze/acme/city").json()
    github.commit({"new.py": "x\n"}, day="2026-02-01")
    after = client.get("/api/analyze/acme/city").json()
    assert before["commit"] != after["commit"]
    assert len(analysis_count) == 2
    assert len(list(settings.cache_dir.iterdir())) == 1  # the older result was replaced


def test_damaged_cache_files_are_ignored(client, github, settings, analysis_count):
    client.get("/api/analyze/acme/city")
    next(settings.cache_dir.iterdir()).write_text("{broken")
    assert client.get("/api/analyze/acme/city").status_code == 200
    assert len(analysis_count) == 2


def test_results_of_an_older_analysis_version_are_replaced(
    client, github, settings, analysis_count, monkeypatch
):
    client.get("/api/analyze/acme/city")
    monkeypatch.setattr("app.cache.ANALYSIS_VERSION", 999)
    client.get("/api/analyze/acme/city")
    assert len(analysis_count) == 2
    assert len(list(settings.cache_dir.iterdir())) == 1


def test_cache_keeps_similar_repo_names_apart(github, settings, client):
    result = client.get("/api/analyze/acme/city").json()
    cache = AnalysisCache(settings.cache_dir)
    commit = github.git("rev-parse", "HEAD")
    assert cache.get(RepoRef("acme", "city"), commit).commit == result["commit"]
    assert cache.get(RepoRef("acme", "city2"), commit) is None
    assert cache.get(RepoRef("acme", "city"), "0" * 40) is None


@pytest.mark.parametrize("repo", ["not a repo", "https://gitlab.com/a/b", ""])
def test_invalid_repo_is_400(client, repo):
    response = client.post("/api/analyze", json={"repo": repo})
    assert response.status_code == 400
    assert "Use owner/repo" in response.json()["detail"]


@pytest.mark.parametrize("body", [{}, {"repo": 5}, []])
def test_malformed_body_is_400(client, body):
    response = client.post("/api/analyze", json=body)
    assert response.status_code == 400
    assert response.json() == {"detail": 'Send JSON like {"repo": "owner/name"}.'}


@pytest.mark.parametrize(
    ("error", "status"),
    [
        (errors.RepoNotFoundError("message"), 404),
        (errors.RepoTooLargeError("message"), 413),
        (errors.EmptyRepoError("message"), 422),
        (errors.GitError("internal details"), 502),
        (errors.AnalysisTimeoutError(), 504),
    ],
)
def test_error_status_codes(client, monkeypatch, error, status):
    def fail(*args):
        raise error

    monkeypatch.setattr(main, "latest_commit", fail)
    response = client.get("/api/analyze/acme/city")
    assert response.status_code == status
    assert response.json() == {"detail": str(error)}
    assert "internal details" not in response.text


def test_every_error_has_a_status_code():
    assert set(main.STATUS_CODES) == set(errors.AnalysisError.__subclasses__())


def test_rate_limit_ignores_cached_results(github, settings):
    with TestClient(create_app(replace(settings, rate_limit_count=1))) as client:
        assert client.get("/api/analyze/acme/city").status_code == 200
        assert client.get("/api/analyze/acme/city").status_code == 200  # from the cache
        github.commit({"new.py": "x\n"}, day="2026-02-01")
        response = client.get("/api/analyze/acme/city")
    assert response.status_code == 429
    assert "Try again in 10 minutes" in response.json()["detail"]
    assert 0 < int(response.headers["Retry-After"]) <= 600


@pytest.mark.parametrize(("header", "second_visitor"), [("CF-Connecting-IP", 200), ("", 429)])
def test_visitors_behind_a_proxy_have_their_own_limits(github, settings, header, second_visitor):
    settings = replace(settings, rate_limit_count=1, client_ip_header=header)
    with TestClient(create_app(settings)) as client:

        def analyze_new_commit(ip: str, day: str) -> int:
            github.commit({"new.py": day}, day=day)
            return client.get(
                "/api/analyze/acme/city", headers={"CF-Connecting-IP": ip}
            ).status_code

        assert analyze_new_commit("203.0.113.1", "2026-02-01") == 200
        assert analyze_new_commit("203.0.113.1", "2026-02-02") == 429
        assert analyze_new_commit("203.0.113.2", "2026-02-03") == second_visitor


def test_rate_limiter_window():
    now = 0.0
    limiter = RateLimiter(max_hits=2, window_s=600, clock=lambda: now)
    assert [limiter.hit("a"), limiter.hit("a"), limiter.hit("a")] == [0, 0, 600]
    assert limiter.hit("b") == 0  # other addresses aren't affected
    now = 599.0
    assert limiter.hit("a") == 1
    now = 600.0
    assert limiter.hit("a") == 0


def test_cors_allows_only_listed_origins(settings):
    with TestClient(create_app(replace(settings, allowed_origins=("https://ok.test",)))) as client:
        allowed = client.get("/api/health", headers={"Origin": "https://ok.test"})
        blocked = client.get("/api/health", headers={"Origin": "https://evil.test"})
    assert allowed.headers["access-control-allow-origin"] == "https://ok.test"
    assert "access-control-allow-origin" not in blocked.headers


def test_settings_from_environment(monkeypatch, tmp_path):
    for name in ("MAX_REPO_MB", "MAX_FILES", "HISTORY_DEPTH", "ANALYSIS_TIMEOUT_S"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)
    defaults = load_settings()
    assert (defaults.max_repo_mb, defaults.max_files) == (200, 5000)
    assert (defaults.history_depth, defaults.analysis_timeout_s) == (1000, 60)
    assert defaults.allowed_origins == Settings.allowed_origins

    monkeypatch.setenv("MAX_FILES", "10")
    monkeypatch.setenv("CACHE_DIR", str(tmp_path))
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://a.test/, https://b.test")
    changed = load_settings()
    assert changed.max_files == 10
    assert changed.cache_dir == tmp_path
    assert changed.allowed_origins == ("https://a.test", "https://b.test")

    monkeypatch.setenv("MAX_FILES", "lots")
    with pytest.raises(ValueError, match="MAX_FILES"):
        load_settings()
