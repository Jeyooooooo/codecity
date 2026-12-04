"""Pydantic models for the API. They define the analysis JSON format.

Python code uses snake_case; the JSON uses camelCase through the alias generator.
"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class LanguageStat(ApiModel):
    language: str
    lines: int
    files: int


class Summary(ApiModel):
    files: int
    lines: int
    commits_analyzed: int
    languages: list[LanguageStat]
    history_truncated: bool


class TimelineWeek(ApiModel):
    week: str = Field(pattern=r"^\d{4}-W\d{2}$")  # ISO week, e.g. "2026-W01"
    commits: int


class FileNode(ApiModel):
    name: str
    path: str
    type: Literal["file"] = "file"
    language: str
    lines: int
    changes: int
    last_modified: date
    contributors: int
    hotspot: float = Field(ge=0, le=1)
    # What the file says about itself or, without that, the main names it defines and uses. The
    # JSON leaves out the empty ones.
    description: str | None = Field(default=None, exclude_if=lambda text: text is None)
    defines: list[str] = Field(default=[], exclude_if=lambda names: not names)
    uses: list[str] = Field(default=[], exclude_if=lambda names: not names)


class DirNode(ApiModel):
    name: str
    path: str
    type: Literal["dir"] = "dir"
    children: list[Annotated[DirNode | FileNode, Field(discriminator="type")]]


class Hotspot(ApiModel):
    path: str
    hotspot: float
    lines: int
    changes: int


class AnalysisResult(ApiModel):
    repo: str
    commit: str
    analyzed_at: datetime
    summary: Summary
    timeline: list[TimelineWeek]
    tree: DirNode
    hotspots: list[Hotspot]


class AnalyzeRequest(ApiModel):
    repo: str


class HealthResponse(ApiModel):
    status: Literal["ok"] = "ok"


class ErrorResponse(ApiModel):
    detail: str
