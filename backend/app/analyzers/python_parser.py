from __future__ import annotations

import ast
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import Any


def parse_python(path: str, source: str) -> dict[str, Any]:
    imports: list[dict[str, Any]] = []
    exports: list[str] = []
    classes: list[dict[str, Any]] = []
    functions: list[str] = []
    inheritance: list[dict[str, Any]] = []
    parse_error: str | None = None

    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return {
            "imports": [],
            "exports": [],
            "classes": [],
            "functions": [],
            "inheritance": [],
            "has_main_guard": "if __name__" in source,
            "parse_error": f"SyntaxError: {exc.msg} (line {exc.lineno})",
        }

    # Imports count wherever they are: inside functions, try blocks and conditions too.
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                imports.append({"module": alias.name, "name": alias.asname or alias.name, "kind": "import", "line": node.lineno})
        elif isinstance(node, ast.ImportFrom):
            module = node.module or ""
            prefix = "." * node.level
            for alias in node.names:
                imports.append(
                    {
                        "module": f"{prefix}{module}",
                        "name": alias.name,
                        "kind": "from",
                        "line": node.lineno,
                    }
                )

    for node in tree.body:
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef):
            functions.append(node.name)
            exports.append(node.name)
        elif isinstance(node, ast.ClassDef):
            bases = [ast.unparse(base) if hasattr(ast, "unparse") else getattr(base, "id", "") for base in node.bases]
            classes.append({"name": node.name, "bases": bases})
            exports.append(node.name)
            for base in bases:
                if base:
                    inheritance.append({"child": node.name, "parent": base, "line": node.lineno})
        elif isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id.isupper():
                    exports.append(target.id)

    has_main_guard = False
    for node in tree.body:
        if isinstance(node, ast.If):
            test = ast.dump(node.test)
            if "__name__" in test and "__main__" in test:
                has_main_guard = True

    return {
        "imports": imports,
        "exports": exports,
        "classes": classes,
        "functions": functions,
        "inheritance": inheritance,
        "has_main_guard": has_main_guard,
        "parse_error": parse_error,
        "symbol_info": python_symbols(tree),
        "source_path": path,
    }


def resolve_python_name(module: str, name: str, current_path: str, path_index: dict[str, str]) -> str | None:
    """Resolve "from module import name", where the name can be a file inside the package."""
    return resolve_python_import(_inside(module, name), current_path, path_index) or resolve_python_import(module, current_path, path_index)


def resolve_python_import(module: str, current_path: str, path_index: dict[str, str]) -> str | None:
    return next(_python_matches(module, current_path, path_index), None)


def find_python_import(item: dict[str, Any], current_path: str, path_index: dict[str, str]) -> tuple[str | None, str | None]:
    """The file of one import, and why it is only a guess."""
    names = [_inside(item["module"], item["name"])] if item["kind"] == "from" else []
    for module in [*names, item["module"]]:
        matches = list(dict.fromkeys(_python_matches(module, current_path, path_index)))
        if matches:
            return matches[0], "several-matches" if len(matches) > 1 else None
    return None, None


def _inside(module: str, name: str) -> str:
    return f"{module}{name}" if module.endswith(".") else f"{module}.{name}"


def _python_matches(module: str, current_path: str, path_index: dict[str, str]) -> Iterator[str]:
    """Where Python starts to look is not written in the code, so every folder above the file is tried, the root first."""
    if not module or module.startswith("."):
        current = Path(current_path).parent
        rel = module.lstrip(".")
        dots = len(module) - len(module.lstrip("."))
        parent = current
        for _ in range(max(dots - 1, 0)):
            parent = parent.parent
        if resolved := _existing_python(parent / rel.replace(".", "/") if rel else parent, path_index):
            yield resolved
        return

    candidate = Path(module.replace(".", "/"))
    if resolved := _existing_python(candidate, path_index):
        yield resolved

    if module.partition(".")[0] in sys.stdlib_module_names:
        return

    current = Path(current_path).parent
    while True:
        for folder in (current, current / "src"):
            if resolved := _existing_python(folder / candidate, path_index):
                yield resolved
        if current.parent == current or str(current) in {".", ""}:
            break
        current = current.parent


def _existing_python(candidate: Path, path_index: dict[str, str]) -> str | None:
    posix = str(candidate).replace("\\", "/")
    options = [
        posix + ".py",
        posix + "/__init__.py",
        posix,
    ]
    for option in options:
        option = option.removeprefix("./")
        if option in path_index:
            return option
    return None


DEFINITIONS = (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)


def python_symbols(tree):
    declarations = []
    references = []
    imports = {}

    def visit(node, scope="", owner="", receiver=""):
        if isinstance(node, DEFINITIONS):
            name = f"{scope}.{node.name}" if scope else node.name
            is_class = isinstance(node, ast.ClassDef)
            kind = "class" if is_class else "method" if scope and scope == owner else "function"
            declarations.append((name, kind, node.lineno))
            if scope:
                references.append((scope, "contains", name, True, node.lineno))
            if is_class:
                for base in node.bases:
                    references.append((name, "extends", ast.unparse(base), False, node.lineno))
            args = [] if is_class else node.args.posonlyargs + node.args.args
            receiver = args[0].arg if kind == "method" and args and not any(
                isinstance(d, ast.Name) and d.id == "staticmethod" for d in node.decorator_list
            ) else ""
            for child in node.body:
                visit(child, name, name if is_class else owner, receiver)
            return
        if not scope and isinstance(node, ast.ImportFrom):
            for alias in node.names:
                imports[alias.asname or alias.name] = ("." * node.level + (node.module or ""), alias.name)
        elif not scope and isinstance(node, ast.Import):
            for alias in node.names:
                imports[alias.asname or alias.name] = (alias.name, "")
        elif scope and isinstance(node, ast.Call):
            target = node.func
            if isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id == receiver:
                references.append((scope, "calls", f"{owner}.{target.attr}", True, node.lineno))
            elif isinstance(target, (ast.Name, ast.Attribute)):
                references.append((scope, "calls", ast.unparse(target), False, node.lineno))
        if not isinstance(node, ast.Lambda):
            for child in ast.iter_child_nodes(node):
                visit(child, scope, owner, receiver)

    visit(tree)
    return declarations, references, imports
