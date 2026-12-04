"""Finds the main names in a file: what it defines at its top level, and what it uses.

This looks at one line at a time instead of parsing the code. That's less exact, but it works the
same way for every language, and nothing in a file can make it fail.
"""

import re
from collections.abc import Sequence
from dataclasses import dataclass

MAX_NAMES = 5
MAX_NAME_LENGTH = 60
MAX_LINE_LENGTH = 400  # longer lines are data or generated code


@dataclass(frozen=True)
class Definition:
    name: str
    line: int  # index of the line it starts on
    exported: bool = False  # marked for use by other files
    is_default: bool = False  # JavaScript's default export


_TYPES = "class|interface|enum|record|struct|trait|object|protocol|mixin|actor|contract|library"

# Each pattern is matched at the start of a line that isn't indented.
_CURLY_BRACE_LANGUAGES = re.compile(
    rf"(?:[a-z@]+\s+){{0,6}}?(?:{_TYPES}|func|fun|function|def|typealias)\s+"
    r"(?:\w[\w<>?]*\.){0,3}(?P<name>[A-Za-z_]\w*)"  # Kotlin: fun String.shorten()
)
_C_TYPE = re.compile(
    r"(?:typedef\s+)?(?:class|struct|enum(?:\s+class)?|union|namespace)\s+(?P<name>[A-Za-z_]\w*)"
    r"[^;()=]*$"
)
_C_FUNCTION = re.compile(r"[A-Za-z_][^=;(]*[\s*&](?P<name>[A-Za-z_][\w:]*)\s*\([^;]*$")
_SQL = re.compile(
    r"create\s+(?:or\s+replace\s+)?(?:temp(?:orary)?\s+|materialized\s+)?"
    r"(?:table|view|function|procedure|type|trigger)\s+(?:if\s+not\s+exists\s+)?"
    r"(?P<name>[\w.\"`\[\]]+)",
    re.IGNORECASE,
)

_PATTERNS = {
    "Python": [r"(?:async\s+def|def|class)\s+(?P<name>[A-Za-z_]\w*)"],
    "Cython": [r"(?:def|class|cdef\s+class|cpdef\s+\w+)\s+(?P<name>[A-Za-z_]\w*)"],
    "Go": [r"(?:func|type)\s+(?P<name>[A-Za-z_]\w*)"],
    "Rust": [
        r"(?P<exported>pub(?:\([^()]*\))?\s+)?(?:(?:async|unsafe|const)\s+){0,3}"
        r"(?:fn|struct|enum|trait|type|union|macro_rules!)\s+(?P<name>[A-Za-z_]\w*)"
    ],
    "Ruby": [r"(?:class|module|def)\s+(?P<name>[A-Za-z_][\w:]*)"],
    "Shell": [r"function\s+(?P<name>[\w-]+)", r"(?P<name>[\w-]+)\s*\(\)"],
    "PowerShell": [r"(?i:function)\s+(?P<name>[\w:-]+)"],
    "SQL": [_SQL],
    "R": [r"(?P<name>[A-Za-z.][\w.]*)\s*(?:<-|=)\s*function\b"],
    "Julia": [r"(?:function|struct|mutable struct|module)\s+(?P<name>\w+)"],
    "Lua": [r"(?:local\s+)?function\s+(?P<name>[\w.:]+)"],
    "Elixir": [r"(?:defmodule|defprotocol)\s+(?P<name>[\w.]+)"],
    "Protocol Buffers": [r"(?:message|service|enum)\s+(?P<name>\w+)"],
    "GraphQL": [r"(?:type|interface|input|enum|union|query|mutation|fragment)\s+(?P<name>\w+)"],
    **dict.fromkeys(
        ["Java", "C#", "Kotlin", "Scala", "Swift", "PHP", "Dart", "Groovy", "Solidity"],
        [_CURLY_BRACE_LANGUAGES],
    ),
    **dict.fromkeys(["C", "C++", "Objective-C", "Objective-C++"], [_C_TYPE, _C_FUNCTION]),
}
_DEFINITIONS = {
    language: [re.compile(pattern) for pattern in patterns]
    for language, patterns in _PATTERNS.items()
}

_NOT_NAMES = frozenset({"if", "for", "while", "switch", "return", "else", "defined", "sizeof"})

_JS_DEFINITION = re.compile(
    r"(?P<exported>export\s+)?(?P<default>default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?"
    r"(?:(?:function\b\s*\*?|class|interface|type|enum|namespace)\s*(?P<name>[\w$]+)|"
    r"(?:const|let|var)\s+(?P<value>[\w$]+)(?P<rest>.*))"
)
_JS_FUNCTION_VALUE = re.compile(
    r"[^=]*=\s*(?:async\s*)?(?:\(|function\b|class\b|[\w$]+\s*=>|(?:React\.)?(?:memo|forwardRef)\b)"
)
_JS_DEFAULT = re.compile(
    r"(?:export\s+default\s+|module\.exports\s*=\s*)(?:[\w.]+\(){0,3}([\w$]+)\)*;?\s*$"
)
_JS_EXPORT_LIST = re.compile(r"(?:export|module\.exports\s*=)\s*\{([^{}]*)\}?")
_JS_EXPORTS_PROPERTY = re.compile(r"(?:module\.)?exports\.([\w$]+)\s*=")

# Only imports of the project's own files, which start with a dot (or "@/", a common shortcut).
_LOCAL_IMPORTS = {
    "Python": re.compile(
        r"^from[ \t]+\.[\w.]*[ \t]+import[ \t]+(\([^()]{0,2000}\)|[^\n(]+)", re.MULTILINE
    ),
    "JavaScript": re.compile(r"""^import\b([^;'"]{1,2000})['"](?:\.{1,2}/|@/)""", re.MULTILINE),
}
_LOCAL_IMPORTS["TypeScript"] = _LOCAL_IMPORTS["JavaScript"]
_IMPORTED_NAME = re.compile(
    r"(?<![\w$])(?!(?:as|from|type|import)\b)([A-Za-z_$][\w$]*)(?:\s+as\s+([\w$]+))?"
)


def find_definitions(lines: Sequence[str], language: str) -> list[Definition]:
    top_level = [
        (i, line)
        for i, line in enumerate(lines)
        if line and not line[0].isspace() and len(line) <= MAX_LINE_LENGTH
    ]
    if language in ("JavaScript", "TypeScript"):
        return _find_in_javascript(top_level)

    patterns = _DEFINITIONS.get(language, [])
    definitions = []
    for i, line in top_level:
        match = next((match for pattern in patterns if (match := pattern.match(line))), None)
        if match and (name := match["name"].strip('"`[]')) not in _NOT_NAMES:
            exported = bool(match.groupdict().get("exported"))
            if language == "Go":
                exported = name[0].isupper()
            definitions.append(Definition(name, i, exported))
    return definitions


def _find_in_javascript(top_level: list[tuple[int, str]]) -> list[Definition]:
    found = []
    default_name = None
    exported_later: set[str] = set()  # in a separate statement, such as `export { a, b }`
    for i, line in top_level:
        if match := _JS_DEFINITION.match(line):
            exported = bool(match["exported"])
            name = match["name"] or match["value"]
            # A constant that isn't exported is a detail, unless it holds a function or class.
            if match["name"] or exported or _JS_FUNCTION_VALUE.match(match["rest"]):
                found.append(Definition(name, i, exported, bool(match["default"])))
        elif match := _JS_DEFAULT.match(line):
            default_name = match[1]
        elif match := _JS_EXPORTS_PROPERTY.match(line):
            found.append(Definition(match[1], i, exported=True))
        elif match := _JS_EXPORT_LIST.match(line):
            exported_later.update(re.findall(r"[\w$]+", match[1]))
    return [
        Definition(
            item.name,
            item.line,
            item.exported or item.name in exported_later or item.name == default_name,
            item.is_default or item.name == default_name,
        )
        for item in found
    ]


def main_definition(definitions: list[Definition], file_name: str) -> Definition | None:
    """The one that the file exists for, such as the class User in User.java."""
    for item in definitions:
        if item.is_default or is_named_after(item.name, file_name):
            return item
    exported = [item for item in definitions if item.exported]
    return exported[0] if len(exported) == 1 else None


def main_names(definitions: list[Definition], file_name: str) -> list[str]:
    """The names other files can use, with the main one first."""
    public = [item for item in definitions if item.exported] or [
        item for item in definitions if not item.name.startswith("_")
    ]
    main = main_definition(definitions, file_name)
    names = [item.name for item in sorted(public, key=lambda item: item != main)]
    return list(dict.fromkeys(name for name in names if len(name) <= MAX_NAME_LENGTH))[:MAX_NAMES]


def used_names(content: str, language: str) -> list[str]:
    """Names that the file imports from other files of the same project."""
    pattern = _LOCAL_IMPORTS.get(language)
    if pattern is None:
        return []
    names = [
        alias if original == "default" else original
        for match in pattern.finditer(content)
        for original, alias in _IMPORTED_NAME.findall(_without_comments(match[1]))
    ]
    return list(dict.fromkeys(name for name in names if len(name) <= MAX_NAME_LENGTH))[:MAX_NAMES]


def _without_comments(text: str) -> str:
    return re.sub(r"(?:#|//)[^\n]*", "", text)


def is_named_after(name: str, file_name: str) -> bool:
    """Compare without case and punctuation: UserCard belongs to user-card.tsx."""
    stem = file_name.lstrip(".").split(".")[0]
    name, stem = (re.sub(r"[\W_]", "", text).casefold() for text in (name, stem))
    return name == stem
