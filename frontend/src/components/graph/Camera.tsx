import { useOnViewportChange, useReactFlow, useStoreApi, type Viewport } from "@xyflow/react";
import { useEffect, useRef } from "react";
import { motion } from "../../workspace/motion";
import { firstView, READABLE } from "./columns";
import { NODE_HEIGHT, NODE_WIDTH } from "./layout";
import type { Point } from "./route";

const viewports = new Map<string, Viewport>();

/**
 * Moves the graph only when it has to: a new view is fitted or put back where it was,
 * and a chosen file is brought into sight.
 */
export function Camera({ viewKey, large, selectedId, clicked, scene }: {
  viewKey: string;
  /** Too many files to fit, so the view starts at a readable size. */
  large: boolean;
  selectedId: string | null;
  /** The file was clicked in the graph, so the user already sees it. */
  clicked: (id: string) => boolean;
  /** Files in columns or on a path. They start at a readable size, around the file they are about. */
  scene: { box: { x: number; y: number; width: number; height: number }; start: Point; top: number } | null;
}) {
  const latest = useRef(scene);
  useEffect(() => {
    latest.current = scene;
  }, [scene]);
  const { fitView, getInternalNode, getNodes, getViewport, setCenter, setViewport } = useReactFlow();
  const store = useStoreApi();
  const shown = useRef("");
  useOnViewportChange({
    onChange: (viewport) => {
      if (shown.current === viewKey) viewports.set(viewKey, viewport);
    },
  });

  useEffect(() => {
    const center = (id: string, zoom: number, duration: number) => {
      const position = getInternalNode(id)?.internals.positionAbsolute;
      if (position) void setCenter(position.x + NODE_WIDTH / 2, position.y + NODE_HEIGHT / 2, { zoom, duration });
    };
    const bringIntoSight = (id: string) => {
      const { width, height } = store.getState();
      const position = getInternalNode(id)?.internals.positionAbsolute;
      if (!position) return;
      const { x, y, zoom } = getViewport();
      const left = position.x * zoom + x;
      const top = position.y * zoom + y;
      const inSight = left >= 0 && top >= 0 && left + NODE_WIDTH * zoom <= width && top + NODE_HEIGHT * zoom <= height;
      if (!clicked(id)) center(id, Math.max(zoom, 0.8), motion());
      else if (!inSight) center(id, zoom, motion());
    };
    // Two frames: when a panel opens, the graph first has to take its new width.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const fresh = shown.current !== viewKey;
        shown.current = viewKey;
        const before = viewports.get(viewKey);
        if (fresh && before) void setViewport(before);
        else if (fresh && latest.current) {
          const { box, start, top } = latest.current;
          void setViewport(firstView(box, start, store.getState(), top));
        }
        else if (fresh && large) {
          const nodes = getNodes();
          const id = selectedId ?? nodes[Math.floor(nodes.length / 2)]?.id;
          if (id) center(id, READABLE, 0);
        } else if (fresh) {
          void fitView({ padding: 0.08, maxZoom: 1 }).then(() => {
            // Nobody finds the open file among dots.
            if (selectedId && getViewport().zoom < 0.3) center(selectedId, READABLE, 0);
          });
        }
        if (selectedId && (!fresh || before)) bringIntoSight(selectedId);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [viewKey, large, selectedId, clicked, store, fitView, getInternalNode, getNodes, getViewport, setCenter, setViewport]);

  return null;
}
