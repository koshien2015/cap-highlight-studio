import styles from "./index.module.css";
import { useProjectList } from "./useProjectList";

export const ProjectList = ({ onOpen }: { onOpen: (slug: string) => void }) => {
  const { projects, title, setTitle, create, isBusy, error } = useProjectList(onOpen);
  return (
    <main className={styles.page}>
      <h1>キャップ野球 ハイライト編集</h1>
      <form
        className={styles.create}
        onSubmit={(e) => {
          e.preventDefault();
          void create();
        }}
      >
        <label htmlFor="new-title">新しい編集の名前</label>
        <input
          id="new-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例: 春季大会 決勝"
        />
        <button className="primary" disabled={isBusy || !title.trim()}>
          作る
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {projects.length > 0 && <h2>これまでの編集</h2>}
      <ul className={styles.list}>
        {projects.map((p) => (
          <li key={p.slug}>
            <button onClick={() => onOpen(p.slug)}>
              <strong>{p.title}</strong>
              <time dateTime={p.updatedAt}>{new Date(p.updatedAt).toLocaleString("ja-JP")}</time>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
};
