import Editor from "@monaco-editor/react";
import { useEffect, useState } from "react";
import { api } from "../../services/api";
import { useTheme } from "../../context/ThemeContext";
import type { FileRecord } from "../../types";
import { EmptyState, ErrorState } from "../ui/states";
import { defineEditorThemes } from "./editorThemes";

export function SourceView({ repoId, fileId }: { repoId: string; fileId: string | null }) {
  const { theme } = useTheme();
  const [file, setFile] = useState<FileRecord | null>(null);
  const [failed, setFailed] = useState<{ fileId: string; message: string } | null>(null);

  useEffect(() => {
    if (!fileId) return;
    let active = true;
    api.file(repoId, fileId)
      .then((result) => {
        if (!active) return;
        setFile(result);
        setFailed(null);
      })
      .catch((reason: unknown) => {
        if (active) setFailed({ fileId, message: reason instanceof Error ? reason.message : "Could not load file content." });
      });
    return () => {
      active = false;
    };
  }, [repoId, fileId]);

  if (!fileId) return <div className="p-4"><EmptyState title="No file open">Choose a file in the Files panel to read its source.</EmptyState></div>;
  if (failed?.fileId === fileId) return <ErrorState message={failed.message} />;
  const shown = file?.id === fileId ? file : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <div className="truncate border-b border-border px-3 py-2 font-mono text-[11px] text-secondary" title={shown?.path}>
        {shown?.path ?? "Loading…"}
      </div>
      <div className="min-h-0 flex-1">
        <Editor
          height="100%"
          theme={`unfold-${theme}`}
          beforeMount={defineEditorThemes}
          language={languageFor(shown?.extension ?? "")}
          value={shown?.content ?? ""}
          options={{
            readOnly: true,
            minimap: { enabled: false },
            fontSize: 12,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </div>
  );
}

function languageFor(ext: string) {
  const map: Record<string, string> = {
    ".ts": "typescript",
    ".tsx": "typescript",
    ".js": "javascript",
    ".jsx": "javascript",
    ".py": "python",
    ".json": "json",
    ".css": "css",
    ".html": "html",
    ".md": "markdown",
  };
  return map[ext] || "plaintext";
}
