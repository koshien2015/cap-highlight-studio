import { CommitInput } from "../../components/CommitInput";
import { CommitTextarea } from "../../components/CommitTextarea";
import styles from "./index.module.css";
import { useScenarioEditor, type ScenarioEditorProps } from "./useScenarioEditor";

const SIDES = [
  { side: "first", label: "先攻" },
  { side: "last", label: "後攻" },
] as const;
const ENDS = [
  { end: "opening", script: "openingScript", label: "冒頭", note: "対戦カードを重ねる" },
  { end: "closing", script: "closingScript", label: "整列", note: "最終スコアを重ねる" },
] as const;
const COLORS = [
  { key: "base", label: "地の色" },
  { key: "line", label: "線の色" },
  { key: "label", label: "強調の文字の色" },
  { key: "accent", label: "得点の色" },
] as const;

type FocusInputProps = { label: string; value: number; onChange: (value: number) => void };
const FocusInput = ({ label, value, onChange }: FocusInputProps) => (
  <label>
    {label}
    <input
      type="range"
      min={0}
      max={1}
      step={0.01}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </label>
);

export const ScenarioEditor = (props: ScenarioEditorProps) => {
  const { project, onSelectScene } = props;
  const { news, teams, sources } = project;
  const vm = useScenarioEditor(props);
  if (!vm.hasGame) return <p>先に「動画と試合」で、試合を取り込んでください</p>;

  const draftButton = (label: string) => (
    <button className={news ? "" : "primary"} disabled={vm.action.isBusy} onClick={vm.draft}>
      {label}
    </button>
  );
  const error = vm.action.error && <p role="alert">{vm.action.error}</p>;
  if (!news)
    return (
      <section>
        <h2>ニュースのシナリオ</h2>
        <p>
          スコアから、使う打席、見出し、実況の原稿、名前の札の下書きを作ります。選び済みの打席があれば、それを使います。
          書き出す動画は、ニュースの見た目に変わります。
        </p>
        {draftButton("シナリオの下書きを作る")}
        {error}
      </section>
    );

  const end = ({ end: key, script, label, note }: (typeof ENDS)[number]) => {
    const clip = news[key];
    return (
      <section className={styles.scene} aria-label={label}>
        <h3>
          {label}
          <small>{note}</small>
        </h3>
        <label className={styles.script}>
          {label}の原稿
          <CommitTextarea
            rows={2}
            value={news[script]}
            onCommit={(text) => vm.updateNews({ [script]: text })}
          />
        </label>
        <div className={styles.row}>
          <button onClick={() => vm.startEnd(key)}>{label}の映像を今の位置から5秒にする</button>
          {clip ? (
            <>
              <span>
                {sources
                  .find((s) => s.id === clip.sourceId)
                  ?.path.split(/[\\/]/)
                  .at(-1)}
              </span>
              {(["in", "out"] as const).map((edge) => (
                <label key={edge}>
                  {label}の映像の{edge === "in" ? "開始" : "終了"}（秒）
                  <CommitInput
                    inputMode="decimal"
                    size={8}
                    value={String(clip[edge])}
                    onCommit={(text) => vm.changeEnd(key, edge, text)}
                  />
                </label>
              ))}
              {vm.isPortrait && (
                <FocusInput
                  label={`${label}の映す位置（左右）`}
                  value={clip.focus ?? 0.5}
                  onChange={(focus) => vm.updateNews({ [key]: { ...clip, focus } })}
                />
              )}
              <button onClick={() => vm.updateNews({ [key]: null })}>{label}の映像を外す</button>
            </>
          ) : (
            <span>なし（{key === "opening" ? "最初の5秒" : "最後の4秒"}に重ねる）</span>
          )}
        </div>
      </section>
    );
  };

  return (
    <section className={styles.page}>
      <h2>ニュースのシナリオ</h2>
      <div className={styles.row}>
        <label>
          動画の形
          <select
            value={vm.isPortrait ? "portrait" : "landscape"}
            onChange={(e) => vm.setPortrait(e.target.value === "portrait")}
          >
            <option value="landscape">横（16:9）</option>
            <option value="portrait">縦（ショート動画）</option>
          </select>
        </label>
        <label>
          回（対戦カードの上）
          <CommitInput value={news.round} onCommit={(value) => vm.updateNews({ round: value })} />
        </label>
        <label className={styles.wide}>
          見出し
          <CommitInput value={news.heading} onCommit={(heading) => vm.updateNews({ heading })} />
        </label>
        {SIDES.map(({ side, label }) => (
          <label key={side}>
            {label}の順位
            <CommitInput
              size={6}
              placeholder={teams[side].shortName}
              value={news.ranks[side]}
              onCommit={(rank) => vm.updateNews({ ranks: { ...news.ranks, [side]: rank } })}
            />
          </label>
        ))}
      </div>
      {end(ENDS[0])}
      <ol className={styles.scenes}>
        {vm.scenes.map((s) => (
          <li key={s.id} className={styles.scene}>
            <h3>
              {s.title}
              <small data-long={s.isTooLong}>
                映像 {s.seconds.toFixed(1)}秒 / 原稿 約{Math.round(s.reading)}秒
                {s.isTooLong && "（読み切れません）"}
              </small>
              <button onClick={() => onSelectScene(s.id)}>カットする</button>
            </h3>
            <label className={styles.script}>
              実況の原稿
              <CommitTextarea
                rows={2}
                value={s.news.script}
                onCommit={(script) => vm.updateScene(s.id, { script })}
              />
            </label>
            {vm.isPortrait && (
              <div className={styles.row}>
                <label className={styles.wide}>
                  画面に出す説明
                  <CommitInput
                    value={s.news.caption ?? ""}
                    onCommit={(caption) => vm.updateScene(s.id, { caption })}
                  />
                </label>
                {s.hasClips && (
                  <FocusInput
                    label="映す位置（左右）"
                    value={s.focus}
                    onChange={(focus) => vm.setSceneFocus(s.id, focus)}
                  />
                )}
              </div>
            )}
            <div className={styles.row}>
              <label>
                名前の札
                <select
                  value={s.news.tag?.who ?? "none"}
                  onChange={({ target: { value } }) =>
                    vm.updateScene(s.id, {
                      tag:
                        value === "pitcher" || value === "batter"
                          ? { who: value, label: s.news.tag?.label ?? "" }
                          : null,
                    })
                  }
                >
                  <option value="none">出さない</option>
                  <option value="pitcher">投手</option>
                  <option value="batter">打者</option>
                </select>
              </label>
              {s.news.tag && (
                <label className={styles.wide}>
                  肩書き
                  <CommitInput
                    value={s.news.tag.label}
                    onCommit={(label) => vm.changeTagLabel(s.id, label)}
                  />
                </label>
              )}
              <label className={styles.check}>
                <input
                  type="checkbox"
                  checked={s.news.situation}
                  onChange={(e) => vm.updateScene(s.id, { situation: e.target.checked })}
                />
                走者と得点を出す
              </label>
              <label>
                得点の帯の文字
                <CommitInput
                  placeholder="自動"
                  value={s.news.band ?? ""}
                  onCommit={(band) => vm.updateScene(s.id, { band: band.trim() || null })}
                />
              </label>
            </div>
          </li>
        ))}
      </ol>
      {end(ENDS[1])}
      <h2>色</h2>
      <div className={styles.row}>
        {COLORS.map(({ key, label }) => (
          <label key={key}>
            {label}
            <CommitInput
              type="color"
              value={news.theme[key]}
              onCommit={(value) => vm.updateNews({ theme: { ...news.theme, [key]: value } })}
            />
          </label>
        ))}
      </div>
      <div className={styles.row}>
        {draftButton("足りない下書きを足す")}
        <button onClick={vm.stop}>ニュースの形をやめる</button>
      </div>
      {error}
    </section>
  );
};
