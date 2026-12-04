"""The FastAPI app: routes, CORS, and turning analyzer errors into HTTP responses."""

import logging
import math
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .analyzer import errors
from .analyzer.build import analyze_repo
from .analyzer.clone import latest_commit, parse_repo, remove_stale_clones
from .analyzer.git import Deadline
from .cache import AnalysisCache
from .config import APP_NAME, APP_TAGLINE, Settings, load_settings
from .ratelimit import RateLimiter
from .schemas import AnalysisResult, AnalyzeRequest, ErrorResponse, HealthResponse

logger = logging.getLogger(__name__)

STATUS_CODES: dict[type[errors.AnalysisError], int] = {
    errors.InvalidRepoError: 400,
    errors.RepoNotFoundError: 404,
    errors.RepoTooLargeError: 413,
    errors.EmptyRepoError: 422,
    errors.GitError: 502,
    errors.AnalysisTimeoutError: 504,
}

ERROR_RESPONSES = {
    code: {"model": ErrorResponse} for code in sorted({*STATUS_CODES.values(), 429})
}


def create_app(settings: Settings) -> FastAPI:
    cache = AnalysisCache(settings.cache_dir)
    limiter = RateLimiter(settings.rate_limit_count, settings.rate_limit_window_s)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        # The margin keeps this from touching a clone another process is still using.
        remove_stale_clones(settings.temp_dir, older_than_s=settings.analysis_timeout_s * 10)
        yield

    app = FastAPI(title=f"{APP_NAME} API", description=APP_TAGLINE, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.allowed_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["Content-Type"],
        expose_headers=["Retry-After"],
    )

    @app.exception_handler(errors.AnalysisError)
    async def handle_analysis_error(_: Request, error: errors.AnalysisError) -> JSONResponse:
        if isinstance(error, errors.GitError):
            logger.warning("git failed: %s", error.stderr.strip())
        return JSONResponse({"detail": str(error)}, STATUS_CODES[type(error)])

    @app.exception_handler(RequestValidationError)
    async def handle_bad_request(_: Request, __: RequestValidationError) -> JSONResponse:
        return JSONResponse({"detail": 'Send JSON like {"repo": "owner/name"}.'}, 400)

    def client_ip(request: Request) -> str:
        if settings.client_ip_header:
            if forwarded := request.headers.get(settings.client_ip_header):
                return forwarded
        return request.client.host if request.client else "unknown"

    # The analyze routes are plain `def`, so FastAPI runs them in worker threads and a long
    # analysis doesn't block other requests.
    def analyze(repo_text: str, request: Request) -> AnalysisResult:
        repo = parse_repo(repo_text)
        deadline = Deadline(settings.analysis_timeout_s)
        commit = latest_commit(repo, deadline)
        if cached := cache.get(repo, commit):
            return cached

        # Only real analyses count toward the limit. Cached results are cheap.
        if wait_s := limiter.hit(client_ip(request)):
            minutes = math.ceil(wait_s / 60)
            raise HTTPException(
                429,
                "You've analyzed several repositories in a short time. Try again in "
                f"{minutes} minute{'s' if minutes > 1 else ''}, or open one from the showcase.",
                headers={"Retry-After": str(wait_s)},
            )

        # The clone can be newer than the commit we looked up, so save under its own commit.
        commit, result = analyze_repo(repo, settings, deadline)
        cache.put(repo, commit, result)
        return result

    @app.get("/api/health")
    def health() -> HealthResponse:
        return HealthResponse()

    @app.post("/api/analyze", responses=ERROR_RESPONSES)
    def analyze_from_body(body: AnalyzeRequest, request: Request) -> AnalysisResult:
        return analyze(body.repo, request)

    @app.get("/api/analyze/{owner}/{name}", responses=ERROR_RESPONSES)
    def analyze_from_path(owner: str, name: str, request: Request) -> AnalysisResult:
        return analyze(f"{owner}/{name}", request)

    return app


app = create_app(load_settings())
