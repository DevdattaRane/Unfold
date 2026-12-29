import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { FileNodeData } from "../../types";
import type { CSSProperties } from "react";
import { categoryColor } from "./categoryColor";

export function FileNode({ data, selected }: NodeProps) {
  const node = data as FileNodeData;

  return (
    <div
      className={`file-node w-[220px] px-3 py-2.5 ${selected ? "is-selected" : ""}`}
      style={{ "--node-color": categoryColor(node.category) } as CSSProperties}
      title={node.path}
    >
      <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0" />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-[13px] font-medium text-text" title={node.name}>
          {node.name}
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[11px] text-secondary">
          <span className="size-2 rounded-pill bg-(--node-color)" />
          {node.category}
        </span>
      </div>
      <div className="mt-1 truncate text-[11px] text-secondary">
        {node.fileId ? node.path : `${node.linesOfCode} LOC · ${node.dependencyCount} internal imports`}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0" />
    </div>
  );
}
