import type { Project } from "../../../core/schema";
import { batterText, resultText } from "../../../core/text";
import styles from "./index.module.css";
import { useAtBatList } from "./useAtBatList";

type Props = {
  project: Project;
  selectedSceneId: string | null;
  onSelect: (sceneId: string) => void;
  onUpdate: (project: Project) => void;
};

export const AtBatList = ({ project, selectedSceneId, onSelect, onUpdate }: Props) => {
  const { game, groups, confirming, toggle, remove, cancel } = useAtBatList(
    project,
    onUpdate,
    onSelect,
  );
  if (!game)
    return <p className={styles.empty}>「動画と試合」で試合を取り込むと、打席が並びます</p>;
  return (
    <nav aria-label="打席" className={styles.list}>
      {groups.map(({ name, rows }) => (
        <section key={`${name}-${rows[0]?.atBat.id}`}>
          <h3>{name}</h3>
          <ul>
            {rows.map((row) => {
              const { atBat, scene } = row;
              const label = `${atBat.order}. ${batterText(game, atBat)} ${resultText(atBat)}`;
              return (
                <li
                  key={atBat.id}
                  data-selected={scene !== undefined && scene.id === selectedSceneId}
                >
                  <input
                    type="checkbox"
                    aria-label={`${label} を使う`}
                    checked={scene !== undefined}
                    onChange={() => toggle(row)}
                  />
                  <button disabled={!scene} onClick={() => scene && onSelect(scene.id)}>
                    <span className={styles.order}>{atBat.order}.</span>
                    <span className={styles.name}>{batterText(game, atBat)}</span>
                    {atBat.hasAdvance && (
                      <span className={styles.mark} title="暴投・捕逸・ボークがあります">
                        途中進塁
                      </span>
                    )}
                    <span className={styles.result}>{resultText(atBat)}</span>
                  </button>
                  {confirming === atBat.id && (
                    <div role="group" className={styles.confirm}>
                      入力した範囲と投球も消えます
                      <button className="danger" onClick={() => remove(atBat.id)}>
                        消す
                      </button>
                      <button onClick={cancel}>やめる</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
};
