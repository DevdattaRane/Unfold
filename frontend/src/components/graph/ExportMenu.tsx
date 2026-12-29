import { Download } from "lucide-react";
import { useState } from "react";
import { download } from "../../services/download";
import { plural } from "../../services/text";
import { useAppStore } from "../../store/useAppStore";
import { Button } from "../ui/Button";
import { Popover } from "../ui/Popover";
import { categoryColor } from "./categoryColor";
import { exportName, pngScale, toJson, toMermaid, toSvg, type Colors, type ExportGraph } from "./exportGraph";

/** Mermaid draws no more connections than this with its normal settings. */
const MERMAID_MOST = 500;

/** The colors of the theme. A saved picture cannot use the variables of the page. */
function pageColors(): Colors {
  const style = getComputedStyle(document.documentElement);
  const value = (name: string) => style.getPropertyValue(name).trim();
  return {
    background: value("--graph-bg"),
    surface: value("--surface"),
    border: value("--border-strong"),
    text: value("--text"),
    secondary: value("--text-secondary"),
    accent: value("--accent"),
    type: (type) => value(categoryColor(type).slice(4, -1)),
  };
}

async function toPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = pngScale(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("empty");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Saves the graph as it is shown now. It is made in this browser. */
export function ExportMenu({ count, things, edges, read }: { count: number; things: string; edges: number; read: () => ExportGraph }) {
  const repo = useAppStore((state) => state.repo);
  const [message, setMessage] = useState("");
  if (!repo) return null;
  const save = (extension: string, type: string, make: (graph: ExportGraph) => string) => () => {
    download(exportName(repo, "graph", extension), make(read()), type);
    setMessage(`Saved as ${extension.toUpperCase()}.`);
  };
  const colored = (graph: ExportGraph) => toSvg(repo, graph, pageColors());
  async function savePng() {
    setMessage("Making the picture…");
    try {
      const { svg, width, height } = colored(read());
      download(exportName(repo!, "graph", "png"), await toPng(svg, width, height));
      setMessage(pngScale(width, height) < 1 ? "Saved as PNG, but smaller than on screen because the graph is very large. SVG stays sharp." : "Saved as PNG.");
    } catch {
      setMessage("This browser could not make the picture. SVG works for every size.");
    }
  }
  const item = "w-full justify-start";
  return (
    <Popover label="Export the graph" text="Export" icon={<Download size={14} />} width={250}>
      <p className="mb-2 text-secondary">Saves what is shown now: {count.toLocaleString("en")} {things} and {plural(edges, "connection")}, with the version, filters and date. The file has the names of your files in it. Nothing is uploaded.</p>
      <div className="-mx-1.5 grid">
        <Button variant="ghost" size="sm" className={item} disabled={!count} onClick={save("svg", "image/svg+xml", (graph) => colored(graph).svg)}>Picture (SVG)</Button>
        <Button variant="ghost" size="sm" className={item} disabled={!count} onClick={() => void savePng()}>Picture (PNG)</Button>
        <Button variant="ghost" size="sm" className={item} disabled={!count} onClick={save("mmd", "text/plain", (graph) => toMermaid(repo, graph))}>Diagram text (Mermaid)</Button>
        <Button variant="ghost" size="sm" className={item} disabled={!count} onClick={save("json", "application/json", (graph) => toJson(repo, graph))}>Data (JSON)</Button>
      </div>
      {edges > MERMAID_MOST ? <p className="mt-2 text-warning">Mermaid normally refuses more than {MERMAID_MOST} connections. Show fewer files first.</p> : null}
      <p role="status" className="mt-2 text-secondary empty:hidden">{message}</p>
    </Popover>
  );
}
