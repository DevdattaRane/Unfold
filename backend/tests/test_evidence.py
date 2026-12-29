from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from app.analyzers.graph_builder import build_analysis
from app.analyzers.js_parser import parse_javascript
from app.analyzers.scanner import scan_repository


def analyze(sources: dict[str, str]) -> dict:
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        for name, content in sources.items():
            (root / name).parent.mkdir(parents=True, exist_ok=True)
            (root / name).write_text(content, encoding="utf-8")
        scanned = scan_repository(root)
        return build_analysis(scanned["files"], scanned["tree"], root)


def evidence(analysis: dict, graph: str = "graph") -> dict:
    """(from, relation, to) -> (line, why it is only inferred)"""
    names = {node["id"]: node["data"]["path"] for node in analysis[graph]["nodes"]}
    return {
        (names[edge["source"]], edge["data"]["relationship"], names[edge["target"]]): (edge["data"]["line"], edge["data"].get("inferred"))
        for edge in analysis[graph]["edges"]
    }


class EvidenceTests(unittest.TestCase):
    def test_python_imports_point_to_their_statement(self) -> None:
        found = evidence(analyze({
            "app/main.py": '"""Text."""\nimport os\n\nfrom app import (\n    store,\n)\n\ndef late():\n    from . import tools\n    from .store import value\n',
            "app/store.py": "value = 1\n",
            "app/tools.py": "",
        }))
        self.assertEqual(found, {
            ("app/main.py", "imports", "app/store.py"): (4, None),
            ("app/main.py", "imports", "app/tools.py"): (9, None),
        })

    def test_javascript_imports_point_to_the_line_that_names_the_file(self) -> None:
        source = (
            "/* one\n   two\n   from './wrong' */\n"
            "// import './wrong'\n"
            "import {\n  a, // first\n  b,\n} from './many';\n"
            "const c = require('./common'); /* x\n */ export * from './all';\n"
            "const page = () => import('./many');\n"
        )
        lines = {item["module"]: item["line"] for item in parse_javascript("a.ts", source)["imports"]}
        self.assertEqual(lines, {"./many": 8, "./all": 10, "./common": 9})
        windows = {item["module"]: item["line"] for item in parse_javascript("a.ts", source.replace("\n", "\r\n"))["imports"]}
        self.assertEqual(windows, lines)

    def test_a_match_that_is_only_a_guess_says_why(self) -> None:
        found = evidence(analyze({
            # Two folders have a helper, and nothing says which one Python would take.
            "tools/run.py": "import helper\nfrom . import extra\n",
            "tools/helper.py": "",
            "tools/extra.py": "",
            "helper.py": "",
            # "@/" is only a habit here, but written down in web/.
            "site/package.json": "{}",
            "site/src/page.ts": "import '@/data'\n",
            "site/src/data.ts": "",
            "web/tsconfig.json": json.dumps({"compilerOptions": {"paths": {"@/*": ["./lib/*"]}}}),
            "web/page.ts": "import '@/data'\nimport 'ui'\nimport 'kit'\n",
            "web/lib/data.ts": "",
            "ui/package.json": json.dumps({"name": "ui", "main": "dist/index.js"}),
            "ui/src/index.ts": "",
            "kit/package.json": json.dumps({"name": "kit", "main": "start.js"}),
            "kit/start.js": "",
        }))
        self.assertEqual({(source, target): why for (source, _, target), (_, why) in found.items()}, {
            ("tools/run.py", "helper.py"): "several-matches",
            ("tools/run.py", "tools/extra.py"): None,
            ("site/src/page.ts", "site/src/data.ts"): "alias",
            ("web/page.ts", "web/lib/data.ts"): None,
            ("web/page.ts", "ui/src/index.ts"): "package-entry",
            ("web/page.ts", "kit/start.js"): None,
        })

    def test_a_parent_class_is_only_certain_when_its_file_is_imported(self) -> None:
        found = evidence(analyze({
            "base.py": "class Base:\n    pass\n",
            "sure.py": "from base import Base\n\nclass Sure(Base):\n    pass\n",
            "guess.py": "\nclass Guess(Base):\n    pass\n",
        }))
        self.assertEqual(found[("sure.py", "extends", "base.py")], (3, None))
        self.assertEqual(found[("guess.py", "extends", "base.py")], (2, "class-name"))

    def test_imports_without_a_file_keep_their_line(self) -> None:
        analysis = analyze({
            "a.py": "import requests\nfrom .missing import x\nimport b\n",
            "b.py": "",
            "c.ts": "import 'react'\n\nimport './gone'\n",
        })
        files = {file["path"]: file for file in analysis["files"]}
        self.assertEqual(files["a.py"]["import_lines"], {"requests": 1, ".missing": 2})
        self.assertEqual(files["a.py"]["unresolved_dependencies"], [".missing"])
        self.assertEqual(files["c.ts"]["import_lines"], {"react": 1, "./gone": 3})

    def test_calls_and_parents_of_symbols_point_to_their_line(self) -> None:
        found = evidence(analyze({
            "a.py": "from b import Base, helper\n\nclass Child(Base):\n    def run(self):\n        return helper()\n",
            "b.py": "class Base:\n    pass\n\ndef helper():\n    pass\n",
        }), "symbol_graph")
        self.assertEqual(found, {
            ("a.py:3", "extends", "b.py:1"): (3, None),
            ("a.py:3", "contains", "a.py:4"): (4, None),
            ("a.py:4", "calls", "b.py:4"): (5, None),
        })


if __name__ == "__main__":
    unittest.main()
