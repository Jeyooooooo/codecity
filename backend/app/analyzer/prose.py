"""Turns the raw lines of a comment or document into one or two plain sentences.

Sentences with email addresses, author credits, or people's names are left out, because results must
not contain personal data. Names are recognized from the git history and from how they're written.
"""

import re
import unicodedata
from collections.abc import Iterable, Iterator, Sequence
from itertools import islice

MAX_LENGTH = 220
SECOND_SENTENCE_LIMIT = 180  # add a second sentence only if both fit in this many characters

_MAX_PARAGRAPHS = 30  # if the first ones aren't useful, the rest won't be either
_MAX_PARAGRAPH_LENGTH = 2000
_MAX_NAME_WORDS = 4

_EMAIL = re.compile(r"\S@\S")
_CREDIT = re.compile(
    r"\b(?:authors?|maintainers?|maintained by|written by|created by|made by|developed by|"
    r"contributed by|adapted from|courtesy|credits?|thanks to|copyright|contact)\b|\(c\)|©",
    re.IGNORECASE,
)
# People who aren't in the git history: "by Jane Doe", or a list such as "Jane Doe, John Roe and"
_FULL_NAME = r"\b[A-Z][\w'’.-]{0,30}(?: [A-Z][\w'’.-]{0,30}){1,3}"
_PEOPLE = re.compile(rf"\b[Bb]y {_FULL_NAME}|(?:{_FULL_NAME}(?:,|,? and|,? &) ){{2}}")
_LICENSE_TEXT = re.compile(
    r"\blicensed? (?:under|to)\b|permission is hereby|redistribution and use|"
    r"free software[:;,] you can|spdx-license|all rights reserved|source code is governed",
    re.IGNORECASE,
)
_LICENSE_PARAGRAPH = re.compile(r"copyright|licen[sc]e|©|\(c\)", re.IGNORECASE)

# Lines that instruct a tool instead of informing a reader
_DIRECTIVE = re.compile(
    r"-\*-|vim?:|eslint|prettier-|jshint|jslint|tslint|stylelint|biome-|@ts-|@flow|@jsx|pylint:|"
    r"flake8:|noqa|ruff:|mypy:|type:|isort:|fmt:|cython:|distutils:|go:|\+build|nolint|<reference|"
    r"syntax=|frozen_string_literal|rubocop:|shellcheck|istanbul|webpack[A-Z]|sourceMappingURL",
    re.IGNORECASE,
)
_SUMMARY_TAG = re.compile(
    r"[@\\](?:file ?overview|overview|file|brief|description|desc|summary)\b:?\s*", re.IGNORECASE
)
_OTHER_TAG = re.compile(r"[@\\][A-Za-z]+\b|:\w[\w ]*:(?!`)")  # @param, \author, :return:
_FIELD = re.compile(
    r"(?:authors?|date|version|created|updated|modified|last modified|since|license|file ?name|"
    r"file|module|project|maintainer|email|url|see|usage|notes?|warning|todo|fixme|xxx|hack)"
    r"\s*(?::|\(|-\s|$)",
    re.IGNORECASE,
)
_LIST_ITEM = re.compile(r"[-*+•]\s|\d+[.)]\s")
# Headings for a part of the code, which some projects put above their imports
_SECTION_HEADING = re.compile(
    r"(?:module |external |local )?(?:dependencies|imports?|includes?|requires?|constants|globals?|"
    r"variables|exports?|types|prototypes?|setup|config(?:uration)?|helpers?)\.?$",
    re.IGNORECASE,
)

_HTML_TAG = (
    r"</?(?:a|b|br|center|code|div|em|h[1-6]|i|img|kbd|li|ol|p|picture|pre|source|span|strong|sub|"
    r"summary|details|sup|ul)\b[^<>]{0,500}>"
)
_MARKUP = [
    (re.compile(pattern, re.IGNORECASE), replacement)
    for pattern, replacement in [
        (r"!\[[^\[\]]{0,300}\]\([^()]{0,500}\)", ""),  # ![image](url)
        (r"\[([^\[\]]{1,300})\](?:\([^()]{0,500}\)|\[[^\[\]]{0,100}\])", r"\1"),  # [text](url)
        (_HTML_TAG, ""),
        (r"\[([a-z_][\w.]{0,100})\]", r"\1"),  # [Name]
        (r"\{@\w+\s+([^{}]{1,200})\}", r"\1"),  # {@link Name}
        (r":[a-z]+(?::[a-z]+)?:`~[\w.]{1,200}\.(\w+)`", r"\1"),  # :class:`~package.Name`
        (r":[a-z]+(?::[a-z]+)?:`[~/]?([^`<>]{1,200}?)(?:\s*<[^<>`]{1,300}>)?`", r"\1"),  # :role:`Name`
        (r"`([^`<>]{1,200}?)\s*<[^<>`]{1,300}>`_{1,2}", r"\1"),  # `text <url>`_
        (r"`([^`]{1,200})`_{0,2}", r"\1"),
        (r"`+|\*\*", ""),
        (r"(?<![\w*])[*_](\w[^*_]{0,200})[*_](?![\w*])", r"\1"),  # *emphasis*
        (r"\s+", " "),
    ]
]
# Not after an initial: "Author: J. Doe" must stay together, so that all of it is left out.
_SENTENCE_END = re.compile(
    r"(?<=[.!?])(?<!e\.g\.)(?<!i\.e\.)(?<!etc\.)(?<!vs\.)(?<!\b[A-Z]\.)(?<!\b[DM]r\.)"
    r"\s+(?=[A-Z0-9\"'(])"
)
_REFERENCE = re.compile(r"(?:please )?(?:see|refer to)\b", re.IGNORECASE)  # only points elsewhere
_LOOKS_LIKE_CODE = re.compile(
    r"[;{}]$|=>|^[\w.]+\s*(?:[:+-]?=)|^[\w.]+\(|"
    r"^(?:import|from|const|let|var|return|if|for|while|def|class|function|export|use|include|"
    r"require|print|console)\b[^.]{0,200}[(;={]"
)


def known_people(names: Iterable[str]) -> frozenset[str]:
    """Prepare author names for `Cleaner`. Skip very short ones, often ordinary words."""
    people = (" ".join(_words(name)[:_MAX_NAME_WORDS]) for name in names)
    return frozenset(name for name in people if " " in name or len(name) >= 5)


def mentions_person(text: str, people: frozenset[str]) -> bool:
    words = _words(text) if people else []
    return any(
        " ".join(words[start : start + size]) in people
        for size in range(1, _MAX_NAME_WORDS + 1)
        for start in range(len(words) - size + 1)
    )


def _words(text: str) -> list[str]:
    return re.findall(r"\w+", text.casefold())


class Cleaner:
    """Call it with lines of text to get one or two sentences, or None if nothing useful is left."""

    def __init__(self, file_name: str, people: frozenset[str] = frozenset()) -> None:
        self._people = people
        # Many comments begin with the file's own name, which the reader can see already.
        self._own_name = re.compile(rf"{re.escape(file_name)}\s*(?:[-:–—]+\s*|$)", re.IGNORECASE)

    def __call__(self, lines: Sequence[str] | None, *, min_words: int = 2) -> str | None:
        paragraphs = _without_license(list(islice(_paragraphs(lines or []), _MAX_PARAGRAPHS)))
        texts = [
            text
            for paragraph in paragraphs
            if (text := self._summarize(paragraph)) and len(text.split()) >= min_words
        ]
        if not texts:
            return None
        # A title of a few words says less than the paragraph after it.
        is_title = len(texts[0].split()) < 4 and texts[0][-1] not in ".!?"
        has_more = len(texts) > 1 and len(texts[1].split()) >= 4
        return texts[1] if is_title and has_more else texts[0]

    def _summarize(self, paragraph: str) -> str | None:
        text = paragraph[:_MAX_PARAGRAPH_LENGTH]
        for pattern, replacement in _MARKUP:
            text = pattern.sub(replacement, text)
        # Control and text-direction characters could garble the page that shows the text.
        text = "".join(char for char in text if unicodedata.category(char)[0] != "C").strip()
        text = self._own_name.sub("", text, count=1) if self._own_name.match(text) else text

        sentences = []
        for sentence in _SENTENCE_END.split(text):
            if self._is_about_people(sentence):
                break  # what follows is often about them too
            if not _REFERENCE.match(sentence):
                sentences.append(sentence)
        if not sentences:
            return None
        text = sentences[0]
        if len(sentences) > 1 and len(text) + len(sentences[1]) < SECOND_SENTENCE_LIMIT:
            text += " " + sentences[1]
        text = _shorten(text.rstrip(" :,-–—"))
        return text if _is_prose(text) else None

    def _is_about_people(self, sentence: str) -> bool:
        return (
            any(pattern.search(sentence) for pattern in (_EMAIL, _CREDIT, _PEOPLE))
            or mentions_person(sentence, self._people)
        )


def _paragraphs(lines: Sequence[str]) -> Iterator[str]:
    """Join lines into paragraphs, without tags, fields, decoration, and tool directives."""
    current: list[str] = []
    skipping = False  # inside a tag such as @param, which can go on for several lines
    for raw_line in [*lines, ""]:
        line = raw_line.strip()
        if not any(char.isalnum() for char in line):  # blank, or a row of dashes
            if current:
                yield " ".join(current)
            current = []
            skipping = False
            continue
        if _DIRECTIVE.match(line):
            continue
        if tag := _SUMMARY_TAG.match(line):
            line = line[tag.end() :]
            skipping = False
        elif _OTHER_TAG.match(line) or _FIELD.match(line) or _LIST_ITEM.match(line):
            skipping = True
        if line and not skipping:
            current.append(line)


def _without_license(paragraphs: list[str]) -> list[str]:
    """Drop a license header. Everything after its first mention belongs to it."""
    if not _LICENSE_TEXT.search(" ".join(paragraphs)):
        return paragraphs
    for i, paragraph in enumerate(paragraphs):
        if _LICENSE_PARAGRAPH.search(paragraph) or _LICENSE_TEXT.search(paragraph):
            return paragraphs[:i]
    return paragraphs


def _shorten(text: str) -> str:
    if len(text) <= MAX_LENGTH:
        return text
    return text[: MAX_LENGTH - 1].rsplit(" ", 1)[0].rstrip(" ,;:.-") + "…"


def _is_prose(text: str) -> bool:
    letters = sum(char.isalpha() or char == " " for char in text)
    return (
        len(text) >= 8
        and "�" not in text  # bytes that weren't valid UTF-8
        and letters >= 0.7 * len(text)
        and not _LOOKS_LIKE_CODE.search(text)
        and not _SECTION_HEADING.match(text)
    )
