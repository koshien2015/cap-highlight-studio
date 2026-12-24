import { useState } from "react";
import type { Listing } from "../../api/client";
import { useClient } from "../../api/ClientContext";
import { useAction } from "../../hooks/useAction";

type Handlers = {
  onAdd: (path: string) => Promise<unknown>;
  onRelink: (id: string, path: string) => Promise<unknown>;
};

/** target は、"new" なら追加、それ以外は指定し直す動画の id */
export const useFilePicker = ({ onAdd, onRelink }: Handlers) => {
  const client = useClient();
  const [target, setTarget] = useState<string | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [path, setPath] = useState("");
  const { isBusy, error, run } = useAction();

  const browse = (dir: string | null) => run(async () => setListing(await client.browse(dir)));
  const open = (next: string) => {
    setTarget(next);
    if (!listing) void browse(null);
  };
  const close = () => setTarget(null);
  const choose = async (file: string) => {
    if (target === null) return;
    if (await run(() => (target === "new" ? onAdd(file) : onRelink(target, file)))) {
      setPath("");
      close();
    }
  };
  /** サーバーの OS に合わせて、フォルダと名前をつなぐ */
  const join = (name: string): string => {
    const dir = listing?.dir ?? "";
    if (dir === "" || /[\\/]$/.test(dir)) return dir + name;
    return `${dir}${dir.includes("\\") ? "\\" : "/"}${name}`;
  };
  return { target, listing, path, setPath, isBusy, error, run, browse, open, close, choose, join };
};
