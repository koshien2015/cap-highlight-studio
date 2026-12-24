import type { Call } from "../../../core/schema";
import { timeText } from "../../../core/text";
import styles from "./index.module.css";
import { usePitchList, type PitchListProps } from "./usePitchList";

const CALLS: { call: Call; label: string }[] = [
  { call: "ball", label: "ボール" },
  { call: "called", label: "見逃し" },
  { call: "swing", label: "空振り" },
  { call: "foul", label: "ファウル" },
  { call: "inPlay", label: "打球" },
  { call: "balk", label: "ボーク" },
];

export const PitchList = (props: PitchListProps) => {
  const { scene, position, selectedPitch, onSelectPitch, onSeek } = props;
  const vm = usePitchList(props);
  return (
    <section aria-label="投球">
      <fieldset className={styles.start}>
        <legend>最初の投球の前のカウント</legend>
        <label>
          ボール
          <select
            value={scene.startCount.ball}
            onChange={(e) => vm.setStartCount({ ball: Number(e.target.value) })}
          >
            {[0, 1, 2, 3].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          ストライク
          <select
            value={scene.startCount.strike}
            onChange={(e) => vm.setStartCount({ strike: Number(e.target.value) })}
          >
            {[0, 1, 2].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </fieldset>

      <h2>投球</h2>
      {scene.pitches.length === 0 && (
        <p className={styles.empty}>投げた瞬間に P を押してください</p>
      )}
      <ol className={styles.pitches}>
        {scene.pitches.map((p, i) => {
          const { sourceId, time } = p;
          return (
            <li
              key={i}
              aria-label={`${i + 1}球目`}
              data-selected={i === selectedPitch}
              onClick={() => onSelectPitch(i)}
            >
              <div className={styles.row}>
                <strong>{i + 1}</strong>
                {sourceId !== null && time !== null ? (
                  <button
                    aria-label={`${timeText(time)} へ`}
                    onClick={() => onSeek({ sourceId, time })}
                  >
                    {timeText(time)}
                  </button>
                ) : (
                  <span className={styles.untimed}>時刻なし</span>
                )}
                <select
                  aria-label="球種"
                  value={p.type ?? ""}
                  onChange={(e) =>
                    vm.patch(i, { type: e.target.value === "" ? null : Number(e.target.value) })
                  }
                >
                  <option value="">球種なし</option>
                  {vm.types.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  className="danger"
                  aria-label="投球を消す"
                  onClick={(e) => {
                    e.stopPropagation();
                    vm.remove(i);
                  }}
                >
                  消す
                </button>
              </div>
              <div className={styles.calls} role="group" aria-label="判定">
                {CALLS.map(({ call, label }) => (
                  <button
                    key={call}
                    aria-pressed={p.call === call}
                    onClick={() => vm.patch(i, { call })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className={styles.row}>
                <button onClick={() => vm.moveToNow(i)}>投球を今の時刻に</button>
                {time !== null && p.resultTime !== null && (
                  <>
                    <span>判定 {timeText(p.resultTime)}</span>
                    <button
                      disabled={!vm.canUseNow(sourceId)}
                      onClick={() => vm.patch(i, { resultTime: position.time })}
                    >
                      判定を今の時刻に
                    </button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <h2>使う範囲</h2>
      {scene.clips.length === 0 && (
        <p className={styles.empty}>始まりで I、終わりで O を押してください</p>
      )}
      <ol className={styles.clips}>
        {scene.clips.map((c, i) => (
          <li key={i}>
            <button onClick={() => onSeek({ sourceId: c.sourceId, time: c.in })}>
              {timeText(c.in)}
            </button>
            〜
            <button onClick={() => onSeek({ sourceId: c.sourceId, time: c.out })}>
              {timeText(c.out)}
            </button>
            <button
              disabled={!vm.canSetEdge(i, "in", scene.clips)}
              onClick={() => vm.setClipEdge(i, "in")}
            >
              開始を今に
            </button>
            <button
              disabled={!vm.canSetEdge(i, "out", scene.clips)}
              onClick={() => vm.setClipEdge(i, "out")}
            >
              終了を今に
            </button>
            <button className="danger" aria-label="範囲を消す" onClick={() => vm.removeClip(i)}>
              消す
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
};
