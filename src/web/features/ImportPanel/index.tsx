import type { Project } from "../../../core/schema";
import styles from "./index.module.css";
import { useImportPanel } from "./useImportPanel";

type Props = { project: Project; onImport: (url: string) => Promise<unknown> };

export const ImportPanel = ({ project: { game, teams }, onImport }: Props) => {
  const { url, setUrl, isBusy, error, submit } = useImportPanel(onImport);
  return (
    <section>
      <h2>試合</h2>
      {game && (
        <div className={styles.game}>
          <p>
            <strong>
              {teams.first.name} 対 {teams.last.name}
            </strong>
            <br />
            {game.title} {game.date}・{game.atBats.length}打席
          </p>
          <button disabled={isBusy} onClick={() => void submit(game.gameId)}>
            取り込み直す
          </button>
        </div>
      )}
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(url);
        }}
      >
        <label htmlFor="game-url">scoresheet の試合ページの URL</label>
        <input id="game-url" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="primary" disabled={isBusy || !url.trim()}>
          {isBusy ? "取り込み中…" : "取り込む"}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </section>
  );
};
