import { correctedGame } from "../../../core/display";
import { batterText, inningText } from "../../../core/text";
import styles from "./index.module.css";
import { useExportPanel, type ExportPanelProps } from "./useExportPanel";

export const ExportPanel = (props: ExportPanelProps) => {
  const { project, sceneId, onSelectScene } = props;
  const vm = useExportPanel(props);
  const { status } = vm;
  const nameOf = (id: string): string => {
    const game = correctedGame(project);
    const atBatId = project.scenes.find((s) => s.id === id)?.atBatId;
    const atBat = game?.atBats.find((a) => a.id === atBatId);
    return game && atBat ? `${inningText(atBat)} ${atBat.order}. ${batterText(game, atBat)}` : "";
  };
  return (
    <section>
      <h2>確認</h2>
      {!vm.isChecked && <p>確認しています…</p>}
      {vm.isChecked && vm.issues.length === 0 && <p>問題はありません</p>}
      <ul className={styles.issues}>
        {vm.issues.map((issue) => {
          const text = (
            <>
              <strong>{issue.level === "error" ? "要修正" : "注意"}</strong>{" "}
              {issue.sceneId && nameOf(issue.sceneId)} {issue.message}
            </>
          );
          const { sceneId: target } = issue;
          return (
            <li key={`${target}-${issue.code}`} data-level={issue.level}>
              {target === null ? (
                text
              ) : (
                <button onClick={() => onSelectScene(target)}>{text}</button>
              )}
            </li>
          );
        })}
      </ul>
      <h2>書き出し</h2>
      <div className={styles.actions}>
        <button className="primary" disabled={!vm.canExportAll} onClick={() => void vm.start()}>
          全体を書き出す
        </button>
        <button
          disabled={!vm.canExportScene}
          onClick={() => sceneId !== null && void vm.start(sceneId)}
        >
          選んだシーンだけ書き出す
        </button>
        {sceneId !== null && <span>選んだシーン: {nameOf(sceneId)}</span>}
      </div>
      {status?.state === "running" && (
        <div className={styles.actions}>
          <progress value={status.progress} aria-label="書き出しの進み具合" />
          <span>{Math.round(status.progress * 100)}%</span>
          <button onClick={() => void vm.cancel()}>中止</button>
        </div>
      )}
      {status?.state === "done" && (
        <p>
          書き出しました
          <br />
          <code>{status.outPath}</code>
        </p>
      )}
      {status?.state === "cancelled" && <p>中止しました</p>}
      {status?.state === "failed" && <p role="alert">{status.message}</p>}
      {vm.error && <p role="alert">{vm.error}</p>}
    </section>
  );
};
