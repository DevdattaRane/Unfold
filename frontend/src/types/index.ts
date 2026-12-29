export interface Repository {
  saved?: boolean;
  id: string;
  name: string;
  owner: string;
  created_at: string;
  status: string;
  stage: string;
  stage_label?: string;
  graph_version?: string | null;
  error?: string | null;
  language?: string | null;
  file_count: number;
  analyzed_files: number;
  warning?: string | null;
  /** Older projects have none of these. */
  source?: "github" | "zip" | "sample" | null;
  source_url?: string | null;
  /** The branch, tag or commit that was asked for. Empty means the default branch. */
  ref?: string | null;
  commit?: string | null;
  analyzed_at?: string | null;
}

export interface FileNodeData {
  name: string;
  path: string;
  category: string;
  color: string;
  linesOfCode: number;
  dependencyCount: number;
  dependents?: number;
  rank: number;
  status: string;
  extension?: string;
  externalCount?: number;
  fileIds?: string[];
  [key: string]: unknown;
}

/** What proves a connection. See docs/evidence.md. */
export interface Evidence {
  relationship: string;
  spec?: string;
  /** The line in the source file. Older projects have none until they are analyzed again. */
  line?: number;
  /** Set when the target is only a guess, with the reason. */
  inferred?: string;
}

export interface GraphPayload {
  packages?: Record<string, string>;
  nodes: Array<{
    id: string;
    type?: string;
    position: { x: number; y: number };
    data: FileNodeData;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    type?: string;
    label?: string;
    data?: Evidence;
  }>;
  stats: {
    nodeCount: number;
    edgeCount: number;
    density: number;
    internalDependencies: number;
    externalDependencies: number;
    visibleEdges: number;
  };
}

export interface MapStep {
  node: GraphPayload["nodes"][number];
  via: string;
  symbol?: boolean;
}

/** Where the user is in the package map or folder overview. */
export interface MapPlace {
  projectKey: string;
  group: string;
  steps: MapStep[];
}

export interface FileRecord {
  id: string;
  name: string;
  path: string;
  extension: string;
  category: string;
  lines_of_code: number;
  size_bytes: number;
  import_count: number;
  export_count: number;
  exports: string[];
  symbols: { classes: Array<{ name: string }>; functions: string[] };
  internal_dependencies: string[];
  external_dependencies: string[];
  unresolved_dependencies: string[];
  /** The lines of the imports that have no file in this project, by name. */
  import_lines?: Record<string, number>;
  dependents: string[];
  in_degree: number;
  out_degree: number;
  rank: number;
  centrality: number;
  is_entry: boolean;
  parse_error?: string | null;
  analyzed: boolean;
  content?: string;
  summary?: string;
}

export interface TreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  id?: string;
  extension?: string;
  children?: TreeNode[];
}

export interface AnalysisOverview {
  entry_points: Array<{ file_id: string; path: string; confidence: string; reason: string }>;
  categories: Record<string, number>;
  languages: Record<string, number>;
  frameworks: string[];
  libraries: string[];
  stats: GraphPayload["stats"];
  file_count: number;
  repo_summary?: string | null;
  /** The manifests that list each framework and library. */
  technology_files?: Record<string, string[]>;
  description?: { text: string; path: string } | null;
  /** Files left out during the import, by reason. null when they were not counted. */
  skipped?: Record<string, number> | null;
}

export interface FileLink {
  id: string;
  path: string;
}

/** One step of the guided exploration, made by the backend from the analysis. */
export interface ExplorationStep {
  id: string;
  title: string;
  goal: string;
  explanation: string;
  files: Array<FileLink & { note: string; line: number | null }>;
  relations: Array<{ from: FileLink; to: FileLink; note: string; evidence?: Partial<Evidence> }>;
  action: { kind?: "source" | "focus" | "folders" | "trace" | "impact"; label?: string; file?: string; line?: number; from?: string; to?: string };
  completed?: boolean;
}

/** Why an import is only in one version. "unreadable", "unknown" and "analysis" are not proof of a change in the code. */
export type ImportReason = "file" | "text" | "target" | "unreadable" | "unknown" | "analysis";
export interface ImportChange {
  from: FileLink;
  to: FileLink;
  reason: ImportReason;
  evidence?: Evidence;
}

/** What changed from an older version, base, to the open one. */
export interface Comparison {
  base: Repository;
  files: {
    added: FileLink[];
    /** The ids belong to the base. */
    removed: FileLink[];
    changed: FileLink[];
    unchanged: number;
    /** Not known, because one of the versions was analyzed before texts were compared. */
    unknown: number;
  };
  imports: { added: ImportChange[]; removed: ImportChange[]; unchanged: number };
  folders: Array<{ name: string; added: number; removed: number; changed: number; imports_added: number; imports_removed: number }>;
}
