import { useEffect, useMemo, useRef, useState } from "react";
import { readProjectFile } from "@/lib/tauri";
import { useProjectStore } from "@/store/project";

const NONE: Record<string, string> = {};

/**
 * These files of the project as they are now, by path: unsaved changes
 * included, and without the open file, whose text the editor has. A file is
 * read from the disk once, and again when it may have changed there.
 */
export function useFileTexts(paths: string[]): Record<string, string> {
  const project = useProjectStore((s) => s.project?.path ?? null);
  const files = useProjectStore((s) => s.files);
  const buffers = useProjectStore((s) => s.buffers);
  const activeFile = useProjectStore((s) => s.activeFile);
  const key = [...new Set(paths)].sort().join("\n");
  const [disk, setDisk] = useState<{ of: string | null; texts: typeof NONE }>({
    of: null,
    texts: NONE,
  });
  const read = useRef<{ of: unknown; texts: Map<string, string> }>({
    of: null,
    texts: new Map(),
  });

  useEffect(() => {
    if (!project) return;
    // A new list of files means that something was written.
    if (read.current.of !== files) read.current = { of: files, texts: new Map() };
    const { texts } = read.current;
    const edited = (path: string) => path === activeFile || buffers[path] !== undefined;
    const wanted = key ? key.split("\n") : [];
    // What is edited now differs on the disk once it is saved.
    for (const path of wanted) if (edited(path)) texts.delete(path);
    let stale = false;
    const timer = setTimeout(() => {
      void (async () => {
        for (const path of wanted)
          if (!edited(path) && !texts.has(path))
            texts.set(path, await readProjectFile(project, path).catch(() => ""));
        if (!stale) setDisk({ of: project, texts: Object.fromEntries(texts) });
      })();
    }, 200);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [project, files, key, buffers, activeFile]);

  return useMemo(() => {
    if (disk.of !== project) return NONE;
    const texts: Record<string, string> = {};
    for (const path of key ? key.split("\n") : []) {
      const text = buffers[path] ?? disk.texts[path];
      if (text !== undefined && path !== activeFile) texts[path] = text;
    }
    return texts;
  }, [disk, project, key, buffers, activeFile]);
}
