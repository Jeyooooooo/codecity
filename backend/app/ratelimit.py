"""A simple in-memory rate limit per IP address. It resets when the server restarts."""

import math
import threading
import time
from collections import deque
from collections.abc import Callable


class RateLimiter:
    def __init__(
        self, max_hits: int, window_s: float, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self._max_hits = max_hits
        self._window_s = window_s
        self._clock = clock
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()  # FastAPI runs our routes in several threads

    def hit(self, key: str) -> int:
        """Record a hit. Returns 0 if it's allowed, otherwise the seconds to wait."""
        with self._lock:
            now = self._clock()
            self._drop_expired(now - self._window_s)
            hits = self._hits.setdefault(key, deque())
            if len(hits) >= self._max_hits:
                return max(1, math.ceil(hits[0] + self._window_s - now))
            hits.append(now)
            return 0

    def _drop_expired(self, cutoff: float) -> None:
        for key, hits in list(self._hits.items()):
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if not hits:
                del self._hits[key]
