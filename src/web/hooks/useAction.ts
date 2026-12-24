import { useCallback, useState } from "react";
import { messageOf } from "../api/client";

/** 時間のかかる処理の、実行中と失敗の表示 */
export const useAction = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (task: () => Promise<unknown>): Promise<boolean> => {
    setIsBusy(true);
    setError(null);
    try {
      await task();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setIsBusy(false);
    }
  }, []);
  return { isBusy, error, run };
};
