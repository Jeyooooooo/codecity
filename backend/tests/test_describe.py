"""Descriptions use the file's own words, and never anybody's name or email address."""

import json
import time

import pytest

from app.analyzer.build import analyze_folder
from app.analyzer.describe import Description, describe
from app.analyzer.prose import MAX_LENGTH, known_people

LICENSE = "Copyright 2020 Acme Inc.\nLicensed under the MIT License, see LICENSE for details."


def text_of(content: str, path: str, language: str, people: frozenset[str] = frozenset()):
    return describe(content, path, language, people).text


# --- The file's own words ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("language", "path", "content"),
    [
        ("Python", "a.py", '"""Reads the settings file."""\nimport os\n'),
        ("Python", "a.py", '#!/usr/bin/env python\n# a\n"""\nReads the settings file.\n"""\n'),
        ("Python", "a.py", "# Reads the settings file.\n\nimport os\n"),
        ("JavaScript", "a.js", "/**\n * Reads the settings file.\n * @param x\n */\nimport b\n"),
        ("JavaScript", "a.js", "'use strict'\n\n// Reads the\n// settings file.\n\nrun()\n"),
        ("Go", "a.go", "// Reads the settings file.\npackage settings\n"),
        ("Rust", "a.rs", "//! Reads the settings file.\n\nuse std::fs;\n"),
        ("Shell", "a.sh", "#!/bin/sh\n# Reads the settings file.\nset -e\n"),
        ("CSS", "a.css", "/* Reads the settings file. */\n\nbody {}\n"),
        ("SQL", "a.sql", "-- Reads the settings file.\n\nselect 1;\n"),
        ("HTML", "a.html", "<!doctype html>\n<title>Reads the settings file.</title>\n"),
        ("YAML", "a.yml", "# Reads the settings file.\n\nname: x\n"),
        ("YAML", "a.yml", "name: x\ndescription: 'Reads the settings file.'\n"),
        ("TOML", "a.toml", '[project]\ndescription = "Reads the settings file."\n'),
        ("JSON", "a.json", '{"description": "Reads the settings file."}'),
        ("Markdown", "a.md", "# Title\n\n[![badge](x)](y)\n\nReads the `settings` file.\n\nMore.\n"),
        ("reStructuredText", "a.rst", "Title\n=====\n\n.. note:: x\n\nReads the settings file.\n"),
    ],
)
def test_description_at_the_top_of_a_file(language, path, content):
    assert text_of(content, path, language).startswith("Reads the settings file.")


def test_notebooks_use_their_first_text():
    cells = [
        {"cell_type": "code", "source": ["import pandas"]},
        {"cell_type": "markdown", "source": ["# Sales\n", "\n", "Explores the sales of 2025."]},
    ]
    notebook = json.dumps({"cells": cells})
    assert text_of(notebook, "a.ipynb", "Jupyter Notebook") == "Explores the sales of 2025."


@pytest.mark.parametrize(
    ("language", "path", "content"),
    [
        ("Python", "card.py", 'import os\n\nclass Card:\n    """A card with a title."""\n'),
        (
            "JavaScript",
            "Card.jsx",
            "import a from 'a'\n\n// A card with a title.\nexport default function Card() {}\n",
        ),
        (
            "Java",
            "Card.java",
            "package a;\n\nimport b;\n\n/** A card with a title. */\n@Keep\npublic class Card {}\n",
        ),
        ("Go", "card.go", "package a\n\n// A card with a title.\ntype Card struct {}\n"),
    ],
)
def test_comment_on_the_main_definition(language, path, content):
    assert text_of(content, path, language) == "A card with a title."


def test_comment_on_the_next_line_is_not_about_the_file():
    code = "// Two spaces per level\nconst indent = 2\n\nexport function a() {}\nexport function b() {}"
    assert describe(code, "x.js", "JavaScript") == Description(defines=["a", "b"])


def test_license_headers_are_skipped():
    hashes = "".join(f"# {line}\n" for line in LICENSE.splitlines())
    assert text_of(f"{hashes}\nimport os\n", "a.py", "Python") is None
    assert text_of(f'{hashes}\n"""Draws a map."""\n', "a.py", "Python") == "Draws a map."
    assert text_of(f"/*\n{LICENSE}\n*/\n\n// Draws a map.\n\n", "a.js", "JavaScript") == "Draws a map."
    assert describe("All about this license.", "LICENSE.md", "Markdown") == Description()
    # But a code file can have the same name.
    assert text_of("// A short note for the reader.\n\n", "Notice.jsx", "JavaScript")


@pytest.mark.parametrize(
    "comment",
    ["eslint-disable no-console", "Module dependencies.", "const a = 1;", "TODO: fix it", "=======", "ok"],
)
def test_comments_that_say_nothing_about_the_file(comment):
    assert text_of(f"// {comment}\n\nrun()\n", "a.js", "JavaScript") is None


def test_lists_do_not_run_into_the_sentence():
    code = "/*\n * A bar chart.\n * - data: the rows\n * - color: of the bars\n */\n\n"
    assert text_of(code, "a.js", "JavaScript") == "A bar chart."


def test_tables_are_not_sentences():
    table = "====  ====  ====\nMin   Max   Mean  of all\n====  ====  ====\n4.3   7.9   5.84\n"
    document = f"Iris\n====\n\n{table}\n\nMeasurements of three kinds of iris.\n"
    expected = "Measurements of three kinds of iris."
    assert text_of(document, "iris.rst", "reStructuredText") == expected


def test_markup_is_removed():
    text = (
        "Uses :class:`~app.city.Map`, :func:`draw`, :ref:`the guide <guide>`, `docs <https://a.b>`_, "
        "**bold**, *light*, and ``code``."
    )
    expected = "Uses Map, draw, the guide, docs, bold, light, and code."
    assert text_of(text, "a.rst", "reStructuredText") == expected
    text = "Uses [a link](https://a.b), ![image](x.png)<b>bold</b>, {@link Map}, and `code`."
    assert text_of(text, "a.md", "Markdown") == "Uses a link, bold, Map, and code."


def test_long_descriptions_are_shortened_at_a_word():
    text = text_of('"""' + "word " * 500 + '"""', "a.py", "Python")
    assert len(text) <= MAX_LENGTH
    assert text.endswith("word…")


# --- Names, when the file says nothing about itself ----------------------------------------------


@pytest.mark.parametrize(
    ("language", "path", "content", "names"),
    [
        ("Python", "a.py", "class B:\n    def c(self): ...\n\ndef _d(): ...\nasync def e(): ...", "B e"),
        ("JavaScript", "a.js", "const x = 1\nconst f = () => 1\nfunction g() {}\nexport { g }", "g"),
        ("JavaScript", "a.js", "exports.f = function () {}\nexports.g = 1", "f g"),
        ("TypeScript", "a.ts", "export interface B {}\nexport const c = 1\nfunction d() {}", "B c"),
        ("Go", "a.go", "package a\nfunc helper() {}\nfunc Open() {}\ntype File struct {}", "Open File"),
        ("Rust", "a.rs", "fn helper() {}\npub fn open() {}\npub(crate) struct File;", "open File"),
        ("Kotlin", "a.kt", "fun String.shorten() = 1\ninternal class B", "shorten B"),
        ("C", "a.c", "static int add(int a) {\n  if (a) {}\n}\nstruct point {\n};", "add point"),
        ("SQL", "a.sql", "CREATE TABLE IF NOT EXISTS users (\n);", "users"),
    ],
)
def test_defined_names(language, path, content, names):
    assert describe(content, path, language) == Description(defines=names.split())


def test_main_name_comes_first():
    code = "export const a = 1\nexport function b() {}\nexport default function Card() {}\n"
    assert describe(code, "card.js", "JavaScript").defines == ["Card", "a", "b"]


def test_files_with_only_their_own_name_also_show_what_they_use():
    code = (
        "import { useState } from 'react'\n"
        "import Chart from './Chart'\n"
        "import {\n  load, // from the API\n  save as store,\n} from '../api'\n"
        "export default function ExploreTab() {}\n"
    )
    assert describe(code, "ExploreTab.jsx", "JavaScript") == Description(
        defines=["ExploreTab"], uses=["Chart", "load", "save"]
    )
    package = "from .client import (  # public\n    Client,\n    connect,\n)\nimport os\n"
    assert describe(package, "__init__.py", "Python") == Description(uses=["Client", "connect"])


# --- Personal data -------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "credit",
    [
        "Written by Jane Doe.",
        "Questions go to jane@example.test first.",
        "The idea is from Jane Doe.",
        "The idea is from JANE  DOE.",
        "Author: J. Doe",
        "Created by Dr. J. K. Doe.",
        "It was started by John Roe. Later, Max Moe joined.",
        "John Roe, Max Moe, and Ann Poe.",
    ],
)
def test_people_are_left_out(credit):
    people = known_people(["Jane Doe", "Al"])
    expected = "Draws the city map."
    for content in (f"// {credit}\n//\n// {expected}\n\n", f"// {expected}\n// {credit}\n\n"):
        assert text_of(content, "a.js", "JavaScript", people) == expected
    assert text_of(f"# Map\n\n{expected} {credit}\n", "README.md", "Markdown", people) == expected


def test_names_from_the_git_history_are_never_in_the_result(repo, settings, deadline):
    files = {
        "a.py": '"""Draws the map. Based on work by Secret Name."""\n',
        "b.py": "# Secret Name made this file for fun.\n\nx = 1\n",
        "c.md": "Please ask secret name about everything here.\n",
    }
    repo.commit(files, day="2026-01-05")
    _, result = analyze_folder(repo.root, "acme/map", settings, deadline)
    data = result.model_dump_json(by_alias=True)
    assert "secret" not in data.lower()
    assert "Draws the map." in data


# --- Untrusted input -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("language", "unit"),
    [
        ("Python", '"""\n'),
        ("Python", "# a\n"),
        ("JavaScript", "/* a\n"),
        ("JavaScript", "import " + "a " * 200 + "\n"),
        ("C", "a " * 150 + "(\n"),
        ("Java", "public " * 50 + "\n"),
        ("Markdown", "[a]("),
        ("Markdown", "`<a *_"),
        ("HTML", "<title "),
        ("JSON", "["),
        ("JSON", '{"description":'),
        ("TOML", "a."),
        ("TOML", "a=["),
        ("YAML", "description: 'a''"),
    ],
)
def test_files_made_to_be_slow_or_to_crash(language, unit):
    start = time.perf_counter()
    describe(unit * (256 * 1024 // len(unit)), "a", language)
    assert time.perf_counter() - start < 2


def test_damaged_text(repo, settings, deadline):
    repo.commit(
        {
            "a.py": b'"""Draws \xff\xfe a map of it."""\n',
            "b.py": '"""Draws \u202ea map\u0007."""\n',
            "c.json": "{broken",
            "d.ipynb": '{"cells": [1]}',
            "e.py": '"""Never closed',
        },
        day="2026-01-05",
    )
    _, result = analyze_folder(repo.root, "acme/map", settings, deadline)
    descriptions = {file.name: file.description for file in result.tree.children}
    assert descriptions.pop("b.py") == "Draws a map."
    assert set(descriptions.values()) == {None}


def test_empty_fields_are_not_in_the_json(repo, settings, deadline):
    repo.commit({"a.py": "x = 1\n", "b.py": "def f(): ...\n"}, day="2026-01-05")
    _, result = analyze_folder(repo.root, "acme/map", settings, deadline)
    nothing, named = json.loads(result.model_dump_json(by_alias=True))["tree"]["children"]
    if nothing["name"] != "a.py":
        nothing, named = named, nothing
    assert not {"description", "defines", "uses"} & nothing.keys()
    assert named["defines"] == ["f"]
    assert not {"description", "uses"} & named.keys()
