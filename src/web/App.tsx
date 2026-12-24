import { useSyncExternalStore } from "react";
import { EditorPage } from "./features/EditorPage";
import { ProjectList } from "./features/ProjectList";

const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const readSlug = () => decodeURIComponent(window.location.hash.slice(1));

export const App = () => {
  const slug = useSyncExternalStore(subscribe, readSlug);
  const open = (next: string) => {
    window.location.hash = encodeURIComponent(next);
  };
  return slug ? (
    <EditorPage key={slug} slug={slug} onClose={() => open("")} />
  ) : (
    <ProjectList onOpen={open} />
  );
};
