import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useClient } from "../api/ClientContext";
import { EditorStore } from "../store/EditorStore";

export const useProjectEditor = (slug: string) => {
  const client = useClient();
  const store = useMemo(() => new EditorStore(client, slug), [client, slug]);
  useEffect(() => {
    void store.start();
    return () => store.stop();
  }, [store]);
  const state = useSyncExternalStore(store.subscribe, store.getState);
  return {
    ...state,
    update: store.update,
    undo: store.undo,
    redo: store.redo,
    resolveConflict: store.resolveConflict,
    runOnServer: store.runOnServer,
  };
};
