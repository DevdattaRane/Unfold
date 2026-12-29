from __future__ import annotations

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from app.analyzers.graph_builder import build_analysis
from app.analyzers.scanner import scan_repository


def analyze(sources: dict[str, str]) -> dict:
    with TemporaryDirectory() as directory:
        root = Path(directory)
        for name, content in sources.items():
            (root / name).parent.mkdir(parents=True, exist_ok=True)
            (root / name).write_text(content, encoding="utf-8")
        scanned = scan_repository(root)
        return build_analysis(scanned["files"], scanned["tree"], root)


def imports(sources: dict[str, str], path: str) -> list[str]:
    return next(file for file in analyze(sources)["files"] if file["path"] == path)["internal_dependencies"]


class ImportResolutionTests(unittest.TestCase):
    def test_python_imports(self) -> None:
        for name, sources, path, expected in (
            ("submodule of a package", {"pkg/__init__.py": "", "pkg/a.py": "", "main.py": "from pkg import a"}, "main.py", ["pkg/a.py"]),
            ("submodule without __init__", {"pkg/a.py": "", "main.py": "from pkg import a"}, "main.py", ["pkg/a.py"]),
            ("relative submodule", {"pkg/__init__.py": "", "pkg/a.py": "", "pkg/b.py": "from . import a"}, "pkg/b.py", ["pkg/a.py"]),
            ("name from a package", {"pkg/__init__.py": "X = 1", "main.py": "from pkg import X"}, "main.py", ["pkg/__init__.py"]),
            ("inside a function", {"a.py": "", "main.py": "def run():\n    import a"}, "main.py", ["a.py"]),
            ("inside try and if", {"a.py": "", "b.py": "", "main.py": "try:\n    import a\nexcept ImportError:\n    pass\nif 1:\n    import b"}, "main.py", ["a.py", "b.py"]),
            ("src folder", {"src/pkg/a.py": "", "tests/test_a.py": "from pkg.a import x"}, "tests/test_a.py", ["src/pkg/a.py"]),
            ("standard library name", {"app/logging.py": "", "app/main.py": "import logging"}, "app/main.py", []),
            ("hidden folder", {".tools/a.py": "", ".tools/b.py": "from .a import x"}, ".tools/b.py", [".tools/a.py"]),
        ):
            with self.subTest(name):
                self.assertEqual(imports(sources, path), expected)

    def test_javascript_imports(self) -> None:
        config = json.dumps({"compilerOptions": {"baseUrl": ".", "paths": {"@/*": ["src/*"], "config": ["src/config.ts"]}}})
        commented = '{\n  // aliases\n  "compilerOptions": {"paths": {"~/*": ["./app/*"],}, /* more */},\n}'
        for name, sources, path, expected in (
            ("alias", {"tsconfig.json": config, "src/a.ts": "", "src/b/c.ts": "import '@/a'"}, "src/b/c.ts", ["src/a.ts"]),
            ("exact alias", {"tsconfig.json": config, "src/config.ts": "", "src/b.ts": "import 'config'"}, "src/b.ts", ["src/config.ts"]),
            ("base folder", {"tsconfig.json": config, "src/a.ts": "", "src/b.ts": "import 'src/a'"}, "src/b.ts", ["src/a.ts"]),
            ("config with comments", {"web/tsconfig.app.json": commented, "web/app/a.ts": "", "web/app/b.ts": "import '~/a'"}, "web/app/b.ts", ["web/app/a.ts"]),
            ("nearest config wins", {"tsconfig.json": config, "src/a.ts": "", "web/tsconfig.json": config, "web/src/a.ts": "", "web/src/b.ts": "import '@/a'"}, "web/src/b.ts", ["web/src/a.ts"]),
            ("usual @ alias", {"web/package.json": "{}", "web/src/a.js": "", "web/src/b.js": "import '@/a'"}, "web/src/b.js", ["web/src/a.js"]),
            ("js name of a ts file", {"a.ts": "", "c.tsx": "", "b.ts": "import './a.js'; import './c.js'"}, "b.ts", ["a.ts", "c.tsx"]),
            ("workspace package", {"packages/ui/package.json": '{"name": "@acme/ui"}', "packages/ui/src/index.ts": "", "packages/ui/src/button.ts": "", "web/a.ts": "import '@acme/ui'; import '@acme/ui/button'"}, "web/a.ts", ["packages/ui/src/button.ts", "packages/ui/src/index.ts"]),
            ("workspace package entry", {"ui/package.json": '{"name": "ui", "main": "./lib/main.js"}', "ui/lib/main.js": "", "a.js": "require('ui')"}, "a.js", ["ui/lib/main.js"]),
            ("comment between names", {"a.ts": "", "b.ts": "import {\n  one, // first\n  /* second */ two,\n} from './a'"}, "b.ts", ["a.ts"]),
            ("commented-out import", {"a.ts": "", "b.ts": "// import './a'\nconst url = 'http://x'; /* import './a' */"}, "b.ts", []),
            ("query", {"a.svg.ts": "", "a.css": "", "b.ts": "import './a.css?inline'"}, "b.ts", ["a.css"]),
            ("external", {"tsconfig.json": config, "b.ts": "import 'react'"}, "b.ts", []),
        ):
            with self.subTest(name):
                self.assertEqual(imports(sources, path), expected)

    def test_odd_config_files_are_ignored(self) -> None:
        for content in ("[]", "null", "{", '{"compilerOptions": []}', '{"compilerOptions": {"baseUrl": 3, "paths": {"a": "b", "c/*": [4]}}}', "[" * 100_000):
            with self.subTest(content[:40]):
                sources = {"tsconfig.json": content, "package.json": content, "a.ts": "", "b.ts": "import './a'; import 'c/d'"}
                self.assertEqual(imports(sources, "b.ts"), ["a.ts"])

    def test_calls_into_an_imported_submodule_are_linked(self) -> None:
        graph = analyze({"pkg/a.py": "def work(): pass", "main.py": "from pkg import a\ndef run():\n    a.work()"})["symbol_graph"]
        self.assertEqual([edge["label"] for edge in graph["edges"]], ["calls"])


if __name__ == "__main__":
    unittest.main()
