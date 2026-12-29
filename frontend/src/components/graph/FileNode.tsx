import { Handle, Position, type NodeProps } from "@xyflow/react";
import { memo } from "react";
import type { FileNodeData } from "../../types";
import { CategoryIcon } from "./CategoryIcon";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** What is shown depends on the zoom: only the name from far away, more from close by. See .file-node in index.css. */
export const FileNode = memo(function FileNode({ data, selected, sourcePosition, targetPosition }: NodeProps) {
  const node = data as FileNodeData;
  const folder = node.path.split("/").slice(-3, -1).join("/");
  return (
    <div className={`file-node ${selected ? "is-selected" : ""}`} title={`${node.path} · ${node.category}`}>
      <Handle type="target" position={targetPosition ?? Position.Left} />
      <CategoryIcon category={node.category} size={15} />
      <div className="min-w-0 flex-1">
        <div className="file-node-name truncate font-medium text-text">{node.name}</div>
        <div className="file-node-more truncate text-[11px] text-secondary">
          {node.fileId ? node.path : <>{folder || "Top folder"}<span className="file-node-extra"> · {plural(node.linesOfCode, "line")}</span></>}
        </div>
      </div>
      <Handle type="source" position={sourcePosition ?? Position.Right} />
    </div>
  );
});
