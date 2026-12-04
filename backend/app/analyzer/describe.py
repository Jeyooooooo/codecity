"""Finds out what a file is for, using only what the file says about itself.

The first choice is the author's own words: the comment or docstring at the top, the opening
paragraph of a document, or the description field of a settings file. Without those, the result is
a list of the main names that the file defines and uses. Files are only read as text, never run.
"""

import json
import re
import tomllib
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

from .definitions import (
    Definition,
    find_definitions,
    is_named_after,
    main_definition,
    main_names,
    used_names,
)
from .files import SourceFile
from .git import Deadline
from .prose import Cleaner, mentions_person

MAX_READ_BYTES = 256 * 1024  # a purpose is explained near the top, so don't read huge files whole
MAX_JSON_BYTES = 1024 * 1024  # JSON can only be read whole
MAX_TOML_LENGTH = 32 * 1024  # a TOML file made for it can take very long to parse


@dataclass(frozen=True)
class Description:
    """The names are only there when there is no text."""

    text: str | None = None
    defines: list[str] = field(default_factory=list)
    uses: list[str] = field(default_factory=list)


def describe_files(
    root: Path, files: Sequence[SourceFile], people: frozenset[str], deadline: Deadline
) -> dict[str, Description]:
    """Describe each file. `people` are names to keep out, prepared by `prose.known_people`."""
    descriptions = {}
    for file in files:
        deadline.check()
        limit = MAX_JSON_BYTES if file.language in _JSON_LANGUAGES else MAX_READ_BYTES
        with (root / file.path).open("rb") as handle:
            content = handle.read(limit).decode("utf-8-sig", "replace")
        descriptions[file.path] = describe(content, file.path, file.language, people)
    return descriptions


def describe(
    content: str, path: str, language: str, people: frozenset[str] = frozenset()
) -> Description:
    name = PurePosixPath(path).name
    if _LEGAL_FILE.match(name):
        return Description()
    clean = Cleaner(name, people)
    if reader := _READERS.get(language):
        return Description(text=reader(content, clean))

    lines = content.splitlines()
    definitions = find_definitions(lines, language)
    text = _text_in_code(lines, language, main_definition(definitions, name), clean)
    if text:
        return Description(text=text)
    defines = [item for item in main_names(definitions, name) if not mentions_person(item, people)]
    if any(not is_named_after(item, name) for item in defines):
        return Description(defines=defines)
    # "ExploreTab.jsx defines ExploreTab" says little. What it's made of says more.
    uses = [item for item in used_names(content, language) if not mentions_person(item, people)]
    return Description(defines=defines, uses=uses)


# Their first sentence says nothing about the project, and they often list people.
_LEGAL_FILE = re.compile(
    r"(?:(?:un)?licen[sc]e|copying|notice|authors|contributors|maintainers|codeowners)"
    r"(?:[-_][\w.-]*|\.(?:md|rst|txt|html))?$",
    re.IGNORECASE,
)


# --- Code ----------------------------------------------------------------------------------------


@dataclass(frozen=True)
class CommentStyle:
    line: tuple[str, ...] = ()  # what a line comment starts with
    block: tuple[tuple[str, str], ...] = ()  # how a block comment starts and ends


_C_STYLE = CommentStyle(("//",), (("/*", "*/"),))
_HASH = CommentStyle(("#",))
_SEMICOLON = CommentStyle((";",))
_MARKUP = CommentStyle((), (("<!--", "-->"),))

_COMMENT_STYLES = {
    **dict.fromkeys(
        [
            "JavaScript", "TypeScript", "C", "C++", "C#", "Objective-C", "Objective-C++", "Swift",
            "Java", "Kotlin", "Scala", "Groovy", "Gradle", "Go", "Rust", "Zig", "D", "V", "Dart",
            "SCSS", "Sass", "Less", "Solidity", "GLSL", "WGSL", "Protocol Buffers",
        ],
        _C_STYLE,
    ),
    **dict.fromkeys(
        [
            "Python", "Cython", "Ruby", "Perl", "R", "Elixir", "Nim", "Shell", "Dockerfile",
            "Makefile", "CMake", "GraphQL", "Nix", "Julia",
        ],
        _HASH,
    ),
    **dict.fromkeys(["Clojure", "Common Lisp", "Emacs Lisp", "Scheme", "Racket"], _SEMICOLON),
    **dict.fromkeys(["Vue", "Svelte", "Astro", "XML", "SVG"], _MARKUP),
    "CSS": CommentStyle((), (("/*", "*/"),)),
    "PHP": CommentStyle(("//", "#"), (("/*", "*/"),)),
    "Terraform": CommentStyle(("#", "//"), (("/*", "*/"),)),
    "F#": CommentStyle(("//",), (("(*", "*)"),)),
    "OCaml": CommentStyle((), (("(*", "*)"),)),
    "PowerShell": CommentStyle(("#",), (("<#", "#>"),)),
    "Batch": CommentStyle(("::", "rem ", "REM ")),
    "SQL": CommentStyle(("--",), (("/*", "*/"),)),
    "Lua": CommentStyle(("--",), (("--[[", "]]"),)),
    "Haskell": CommentStyle(("--",), (("{-", "-}"),)),
    "Elm": CommentStyle(("--",), (("{-", "-}"),)),
    "Erlang": CommentStyle(("%",)),
    "Visual Basic": CommentStyle(("'",)),
    "Vim script": CommentStyle(('"',)),
    "INI": CommentStyle(("#", ";")),
    "Assembly": CommentStyle((";", "#", "//"), (("/*", "*/"),)),
    "Fortran": CommentStyle(("!",)),
}  # fmt: skip

_DOCSTRING_LANGUAGES = frozenset({"Python", "Cython"})
_MAX_SIGNATURE_LINES = 20

# Lines that can come before the comment about the file
_PROLOGUE = re.compile(
    r"<\?(?:php|xml)|<!doctype|#pragma once|package [\w.]+;?$|---$|declare\(strict|"
    r"""['"]use (?:client|strict|server)['"]""",
    re.IGNORECASE,
)
_IMPORT = re.compile(r"(?:import|from|use|using|require)\b|[#@](?:import|include|use)\b")
# A comment right above one of these is about the file. In YAML, they're usually the first key.
_FILE_HEADER = re.compile(
    r"(?:package|module|defmodule|library|namespace)\b|(?:name|version|on|apiVersion)\s*:"
)


def _text_in_code(
    lines: list[str], language: str, main: Definition | None, clean: Cleaner
) -> str | None:
    """What the file says about itself, or else about the one thing that it exists for."""
    if language in _DOCSTRING_LANGUAGES:
        first_code = next(
            (i for i, line in enumerate(lines) if line.strip() and not line.startswith("#")), None
        )
        if first_code is not None and (text := clean(_read_docstring(lines, first_code))):
            return text
    style = _COMMENT_STYLES.get(language)
    if style is None:
        return None
    if text := _comment_about_file(lines, style, clean):
        return text
    if main is None:
        return None
    if language in _DOCSTRING_LANGUAGES:
        return clean(_docstring_of(lines, main.line))
    return clean(_comment_above(lines, main.line, style))


def _comment_about_file(lines: list[str], style: CommentStyle, clean: Cleaner) -> str | None:
    """The first comment at the top that's about the whole file, not only about the next line."""
    i = 0
    after_shebang = bool(lines) and lines[0].startswith("#!/")
    if after_shebang:
        i = 1
    while i < len(lines):
        line = lines[i].strip()
        if not line or _PROLOGUE.match(line):
            i += 1
            continue
        comment = _read_comment(lines, i, style)
        if comment is None:
            return None  # the code begins here
        body, is_block, i = comment
        next_line = lines[i].strip() if i < len(lines) else ""
        is_about_file = (
            not next_line
            or after_shebang
            or bool(_FILE_HEADER.match(next_line))
            or (is_block and bool(_IMPORT.match(next_line)))
        )
        if is_about_file and (text := clean(body)):
            return text
        after_shebang = False
    return None


def _read_comment(
    lines: list[str], start: int, style: CommentStyle
) -> tuple[list[str], bool, int] | None:
    """Read the comment starting on a line. Returns its text, whether it's a block, and its end."""
    first = lines[start].strip()
    for opening, closing in style.block:
        if not first.startswith(opening):
            continue
        body = []
        for i in range(start, len(lines)):
            line = first[len(opening) :] if i == start else lines[i].strip()
            text, found, _ = line.partition(closing)
            body.append(text.strip().lstrip("*!").strip())
            if found:
                return body, True, i + 1
        return None  # never closed
    marker = next((marker for marker in style.line if first.startswith(marker)), None)
    if marker is None:
        return None
    end = start
    while end < len(lines) and lines[end].strip().startswith(marker):
        end += 1
    # Repeated markers and "!" are used for documentation comments, such as /// and //!
    body = [line.strip()[len(marker) :].lstrip(marker[0] + "!") for line in lines[start:end]]
    return body, False, end


def _comment_above(lines: list[str], line: int, style: CommentStyle) -> list[str] | None:
    end = line - 1
    while end >= 0 and lines[end].strip().startswith(("@", "#[", "[")):  # annotations
        end -= 1
    if end < 0 or not lines[end].strip():
        return None
    # Go up to where the comment starts, and then read it from there.
    start = end
    is_block = any(lines[end].strip().endswith(closing) for _, closing in style.block)
    if is_block:
        openings = tuple(opening for opening, _ in style.block)
        while start > 0 and not lines[start].strip().startswith(openings):
            start -= 1
    else:
        while start > 0 and lines[start - 1].strip().startswith(style.line or ("\0",)):
            start -= 1
    comment = _read_comment(lines, start, style)
    return comment[0] if comment and comment[2] == end + 1 else None


_DOCSTRING_START = re.compile(r"""[rRuU]?("{3}|'{3}|"|')""")


def _docstring_of(lines: list[str], definition: int) -> list[str] | None:
    for i in range(definition, min(definition + _MAX_SIGNATURE_LINES, len(lines) - 1)):
        if lines[i].rstrip().endswith(":"):
            return _read_docstring(lines, i + 1)
    return None


def _read_docstring(lines: list[str], start: int) -> list[str] | None:
    first = lines[start].strip()
    opening = _DOCSTRING_START.match(first)
    if not opening:
        return None
    quote = opening[1]
    text = first[opening.end() :]
    if len(quote) == 1:
        return [text[:-1]] if text.endswith(quote) and quote not in text[:-1] else None
    body = []
    for line in [text, *lines[start + 1 :]]:
        before, found, _ = line.partition(quote)
        body.append(before)
        if found:
            return body
    return None


# --- Documents and settings ----------------------------------------------------------------------

_FRONT_MATTER = re.compile(r"---[ \t]*\n(.{0,5000}?)\n---[ \t]*(?:\n|$)", re.DOTALL)
_DESCRIPTION_LINE = re.compile(
    r"""^description[ \t]*:[ \t]*(?:"([^"\n]+)"|'([^'\n]+(?:''[^'\n]+)*)'|([^\s'"|>][^\n]*))""",
    re.MULTILINE,
)
_HTML_TITLE = re.compile(r"<title[^<>]{0,200}>([^<{]{1,300})<", re.IGNORECASE)
_HEADING = re.compile(r"#{1,6}\s")
# Tables, lists, badges, directives, options, and link targets aren't paragraphs.
_NOT_PROSE = re.compile(r"\||=+\s+=|[-*+]\s|\d+[.)]\s|\[!|\.\.|:\w[\w -]*:(?!`)|\[[^\]]+\]:")


def _read_document(content: str, clean: Cleaner) -> str | None:
    """The first real paragraph of a Markdown or reStructuredText file."""
    if front_matter := _FRONT_MATTER.match(content):
        if text := _yaml_description(front_matter[1], clean):
            return text
        content = content[front_matter.end() :]

    kept = []
    in_code = in_comment = skipping = False
    for raw_line in content.splitlines():
        line = raw_line.strip()
        starts_paragraph = not kept or not kept[-1]
        if line.startswith(("```", "~~~")):
            in_code = not in_code
            line = ""
        in_comment = in_comment or line.startswith("<!--")
        if not line or in_code or in_comment or _HEADING.match(line):
            in_comment = in_comment and "-->" not in line
            skipping = False
            kept.append("")
            continue
        is_indented = raw_line.startswith(("    ", "\t"))  # code, or the content of a directive
        skipping = skipping or bool(_NOT_PROSE.match(line)) or (starts_paragraph and is_indented)
        kept.append("" if skipping else line.lstrip("> "))
    return clean(kept, min_words=4)


def _read_text(content: str, clean: Cleaner) -> str | None:
    """Plain text files are often lists or data, so only accept a complete sentence."""
    text = _read_document(content, clean)
    return text if text and text[-1] in ".!?…" else None


def _read_json(content: str, clean: Cleaner) -> str | None:
    try:
        return _description_field(json.loads(content), clean)
    except (ValueError, RecursionError):
        return None


def _read_notebook(content: str, clean: Cleaner) -> str | None:
    try:
        cells = json.loads(content)["cells"]
        texts = ["".join(cell["source"]) for cell in cells if cell["cell_type"] == "markdown"]
    except (ValueError, RecursionError, KeyError, TypeError):
        return None
    return _read_document("\n\n".join(texts), clean)


def _read_toml(content: str, clean: Cleaner) -> str | None:
    try:
        data = tomllib.loads(content) if len(content) <= MAX_TOML_LENGTH else {}
    except (ValueError, RecursionError):
        data = {}
    for section in ("project", "package", None):  # pyproject.toml, Cargo.toml, and others
        if text := _description_field(data.get(section) if section else data, clean):
            return text
    return _comment_about_file(content.splitlines(), _HASH, clean)


def _read_yaml(content: str, clean: Cleaner) -> str | None:
    comment = _comment_about_file(content.splitlines(), _HASH, clean)
    return comment or _yaml_description(content, clean)


def _yaml_description(content: str, clean: Cleaner) -> str | None:
    line = _DESCRIPTION_LINE.search(content)
    return clean([line[1] or line[2] or line[3]]) if line else None


def _read_html(content: str, clean: Cleaner) -> str | None:
    comment = _comment_about_file(content.splitlines(), _MARKUP, clean)
    title = _HTML_TITLE.search(content)
    return comment or (clean([title[1]]) if title else None)


def _description_field(data: object, clean: Cleaner) -> str | None:
    value = data.get("description") if isinstance(data, dict) else None
    return clean(value.splitlines()) if isinstance(value, str) else None


_READERS: dict[str, Callable[[str, Cleaner], str | None]] = {
    **dict.fromkeys(["Markdown", "MDX", "reStructuredText", "AsciiDoc"], _read_document),
    "Text": _read_text,
    "JSON": _read_json,
    "Jupyter Notebook": _read_notebook,
    "TOML": _read_toml,
    "YAML": _read_yaml,
    "HTML": _read_html,
}
_JSON_LANGUAGES = frozenset({"JSON", "Jupyter Notebook"})
