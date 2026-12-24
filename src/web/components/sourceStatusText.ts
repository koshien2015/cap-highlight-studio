import type { SourceStatus } from "../api/client";

export const sourceStatusText = (status: SourceStatus | undefined): string => {
  switch (status?.state) {
    case "ready":
      return "準備完了";
    case "queued":
      return "プレビューの順番待ち";
    case "running":
      return `プレビューを作成中 ${Math.round(status.progress * 100)}%`;
    case "missing":
    case "failed":
      return status.message ?? "失敗しました";
    default:
      return "確認中";
  }
};
