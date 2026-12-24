import { useState } from "react";
import { useAction } from "../../hooks/useAction";

export const useImportPanel = (onImport: (url: string) => Promise<unknown>) => {
  const [url, setUrl] = useState("");
  const { isBusy, error, run } = useAction();
  return { url, setUrl, isBusy, error, submit: (target: string) => run(() => onImport(target)) };
};
