from __future__ import annotations

import time
import unittest

from app.analyzers.js_parser import parse_javascript


def modules(source: str) -> list[str]:
    return [item["module"] for item in parse_javascript("a.ts", source)["imports"]]


class JavaScriptParserTests(unittest.TestCase):
    def test_finds_every_import_form(self) -> None:
        source = """
import React, { useState } from 'react';
import type { User } from "./types";
import * as api from './api';
import {
  first,
  second as other,
} from './many';
import './side-effect.css';
import $ from 'jquery'
export { value } from './value';
export * from "./all";
export type { Props } from './props';
const fs = require('fs');
const page = () => import('./page');
"""
        self.assertEqual(
            modules(source),
            ["react", "./types", "./api", "./many", "./side-effect.css", "jquery",
             "./value", "./all", "./props", "fs", "./page"],
        )

    def test_large_files_are_parsed_quickly(self) -> None:
        sources = {
            "repeated imports": "import a " * 40_000,
            "spaces": "import " + " " * 200_000,
            "unclosed strings": "'\\" * 200_000,
            "unclosed comments": "/*" * 200_000,
            "large index": "\n".join(f'export * from "./m{n}"' for n in range(8_000)),
        }
        for name, source in sources.items():
            with self.subTest(name):
                started = time.perf_counter()
                parse_javascript("a.ts", source)
                self.assertLess(time.perf_counter() - started, 2)


if __name__ == "__main__":
    unittest.main()
