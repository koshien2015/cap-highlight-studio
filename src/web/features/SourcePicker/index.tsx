import type { Project } from "../../../core/schema";
import { isSourceUsed } from "../../../core/scenes";
import { timeText } from "../../../core/text";
import { sourceStatusText } from "../../components/sourceStatusText";
import { useSourceStatuses } from "../../hooks/useSourceStatuses";
import styles from "./index.module.css";
import { useFilePicker } from "./useSourcePicker";

type Props = {
  slug: string;
  project: Project;
  onAdd: (path: string) => Promise<unknown>;
  onRelink: (id: string, path: string) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
};

export const SourcePicker = ({ slug, project, onAdd, onRelink, onRemove }: Props) => {
  const statuses = useSourceStatuses(slug, project.sources);
  const picker = useFilePicker({ onAdd, onRelink });
  const { listing } = picker;
  return (
    <section>
      <h2>動画</h2>
      <ul className={styles.sources}>
        {project.sources.map((s) => (
          <li key={s.id}>
            <strong>{s.path.split(/[\\/]/).at(-1)}</strong>
            <span>{timeText(s.duration)}</span>
            <span className={styles.status}>{sourceStatusText(statuses[s.id])}</span>
            {statuses[s.id]?.state === "missing" && (
              <button onClick={() => picker.open(s.id)}>場所を指定し直す</button>
            )}
            <button
              disabled={picker.isBusy || isSourceUsed(project, s.id)}
              title={isSourceUsed(project, s.id) ? "使う範囲か投球があるので外せません" : undefined}
              onClick={() => void picker.run(() => onRemove(s.id))}
            >
              外す
            </button>
          </li>
        ))}
      </ul>
      {picker.target === null ? (
        <button className="primary" onClick={() => picker.open("new")}>
          動画を追加
        </button>
      ) : (
        <div className={styles.picker}>
          <form
            className={styles.path}
            onSubmit={(e) => {
              e.preventDefault();
              void picker.choose(picker.path);
            }}
          >
            <label htmlFor="video-path">パスを貼り付ける</label>
            <input
              id="video-path"
              value={picker.path}
              onChange={(e) => picker.setPath(e.target.value)}
            />
            <button disabled={picker.isBusy || !picker.path.trim()}>決定</button>
          </form>
          <p className={styles.dir}>{listing?.dir || "ドライブ"}</p>
          <ul className={styles.files}>
            {listing && listing.parent !== null && (
              <li>
                <button onClick={() => void picker.browse(listing.parent)}>↑ 上のフォルダ</button>
              </li>
            )}
            {listing?.dirs.map((name) => (
              <li key={name}>
                <button
                  className={styles.folder}
                  onClick={() => void picker.browse(picker.join(name))}
                >
                  {name}
                </button>
              </li>
            ))}
            {listing?.videos.map((name) => (
              <li key={name}>
                <button
                  className={styles.video}
                  disabled={picker.isBusy}
                  onClick={() => void picker.choose(picker.join(name))}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
          <button onClick={picker.close}>閉じる</button>
        </div>
      )}
      {picker.error && <p role="alert">{picker.error}</p>}
    </section>
  );
};
