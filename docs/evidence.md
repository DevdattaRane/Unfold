# Evidence contract

Every connection that Unfold shows can say which line of source code proves it, and whether the target is certain. The website uses this today. Other clients, such as a later editor extension, can read the same JSON.

## One connection

`GET /api/repositories/{id}/graph?mode=files` and `?mode=symbols` return edges:

```json
{
  "id": "main-py-1a2b__imports__store-py-3c4d",
  "source": "main-py-1a2b",
  "target": "store-py-3c4d",
  "data": { "relationship": "imports", "spec": "app.store", "line": 4, "inferred": "several-matches" }
}
```

| Field | Meaning |
|---|---|
| `relationship` | `imports` or `extends` between files. `calls`, `contains` or `extends` between Python functions and classes. |
| `spec` | The module or class name as it is written in the source. Not set in the symbol graph. |
| `line` | The line in the **source** file, counted from 1. Missing in projects analyzed before this field existed. "Analyze again" adds it. |
| `inferred` | Only set when the target is a guess. The value says why. |

The steps of `GET /api/repositories/{id}/syllabus` and the imports of `GET /api/repositories/{id}/compare` carry the same object as `evidence`. In a comparison, the line belongs to the version that has the import. The JSON export of the graph has `spec`, `line` and `inferred`, there as a sentence.

## Three kinds of answers

**Found in code.** `line` is set and `inferred` is missing. The statement is on that line, and the name in it leads to the target file.

**Inferred.** The statement is on that line, but the target is a guess:

| `inferred` | Why it is a guess |
|---|---|
| `class-name` | A class with this name exists in the target, but the source file does not import that file. |
| `alias` | `@/` was read as the `src` folder or the package folder, because no configuration says so. |
| `package-entry` | The start file that `package.json` names is not in the project, so the usual source file was taken. |
| `several-matches` | More than one file fits a Python import. The root folder comes first, then the closest one. |

An `extends` edge without `line` comes from an older analysis. Treat it as inferred.

**Unresolved.** A file lists these in `unresolved_dependencies` (`GET /files` and `GET /files/{file_id}`): relative imports without a file in the project. `import_lines` gives the line of each one, and of each name in `external_dependencies`:

```json
{ "unresolved_dependencies": ["./gone"], "external_dependencies": ["react"], "import_lines": { "./gone": 3, "react": 1 } }
```

A file with a `parse_error` could not be read, so its connections are missing. That does not mean that it has none.

## Limits

- This is static analysis. It does not say what runs, in which order, or that a change is safe.
- A pair of files has one `imports` edge, with the first statement found. For JavaScript and TypeScript, that is the line that names the module.
- Python is read with its own parser. JavaScript and TypeScript are read with text patterns, so an import inside a string can be counted.
- Python's search path is not written in the code. Unfold tries the root folder and then each folder above the file.
- Imports of packages from outside are listed by name only. An absolute import that is misspelled looks like one of them.
- The line belongs to the version that was analyzed. After a change to the code, analyze again.

## Compatibility

Fields are only added. A client has to accept a missing `line` and an unknown value of `inferred`, and should treat an unknown value as inferred.

## Notes for an editor extension

Not part of the website. To keep the two apart:

- Share this contract and the wording above, not the look of the website. An editor has its own colors, fonts and icons.
- `source`, `target` and `line` are enough for "go to", a list of references and a tree of relations in the editor's own views.
- The rules for focus, impact and traced paths are in `paths.ts` and `columns.ts`, and the wording for guesses is in `evidence.ts`, all in `frontend/src/components/graph/`. They use only nodes and edges, no page and no React.
