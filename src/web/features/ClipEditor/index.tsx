import { displayAtPosition } from "../../../core/display";
import { timeText } from "../../../core/text";
import { mediaUrl } from "../../../video/props";
import { ScoreBox } from "../../../video/ScoreBox";
import { sourceStatusText } from "../../components/sourceStatusText";
import { Stage } from "../../components/Stage";
import styles from "./index.module.css";
import { useClipEditor, type ClipEditorProps } from "./useClipEditor";

export const ClipEditor = (props: ClipEditorProps) => {
  const { slug, project, scene, selectedPitch, onSelectPitch } = props;
  const vm = useClipEditor(props);
  const { source, time } = vm;
  if (!source) return <p className={styles.empty}>「動画と試合」で動画を追加してください</p>;
  const percent = (t: number) => `${(t / source.duration) * 100}%`;
  return (
    <section aria-label="カット">
      {project.sources.length > 1 && (
        <label className={styles.source}>
          動画
          <select value={vm.sourceId} onChange={(e) => vm.selectSource(e.target.value)}>
            {project.sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.path.split(/[\\/]/).at(-1)}
              </option>
            ))}
          </select>
        </label>
      )}
      <Stage
        video={
          <video
            key={`${source.id}-${vm.isWaiting}`}
            ref={vm.video}
            src={mediaUrl(`/media/${slug}`, source.id, "proxy")}
            preload="auto"
            onLoadedMetadata={vm.onLoaded}
            onSeeked={vm.onSeeked}
            onPlay={() => vm.setIsPlaying(true)}
            onPause={() => vm.setIsPlaying(false)}
            onClick={vm.togglePlay}
          />
        }
      >
        <ScoreBox
          display={displayAtPosition(project, scene.id, vm.position)}
          teams={project.teams}
        />
      </Stage>
      {vm.isWaiting && (
        <p role="status" className={styles.hint}>
          {sourceStatusText(vm.status)}
        </p>
      )}
      <div className={styles.timeline}>
        {scene.clips
          .filter((c) => c.sourceId === source.id)
          .map((c) => (
            <span
              key={`${c.in}-${c.out}`}
              className={styles.clip}
              style={{ left: percent(c.in), width: percent(c.out - c.in) }}
            />
          ))}
        {vm.inPoint?.sourceId === source.id && (
          <span className={styles.inPoint} style={{ left: percent(vm.inPoint.time) }} />
        )}
        <input
          type="range"
          aria-label="再生位置"
          min={0}
          max={source.duration}
          step={0.01}
          value={time}
          onChange={(e) => vm.moveTo(Number(e.target.value))}
        />
        {scene.pitches.map((p, i) =>
          p.sourceId === source.id && p.time !== null ? (
            <button
              key={i}
              className={styles.pitch}
              style={{ left: percent(p.time) }}
              data-selected={i === selectedPitch}
              aria-label={`${i + 1}球目 ${timeText(p.time)}`}
              onClick={() => {
                onSelectPitch(i);
                vm.moveTo(p.time ?? 0);
              }}
            />
          ) : null,
        )}
      </div>
      <div className={styles.controls}>
        <button onClick={vm.togglePlay}>
          {vm.isPlaying ? "停止" : "再生"} <kbd>Space</kbd>
        </button>
        <output className={styles.time}>
          {timeText(time)} / {timeText(source.duration)}
        </output>
        <button onClick={vm.markIn}>
          範囲の開始 <kbd>I</kbd>
        </button>
        <button onClick={vm.markOut}>
          範囲の終了 <kbd>O</kbd>
        </button>
        <button className="primary" onClick={vm.markPitch}>
          投球 <kbd>P</kbd>
        </button>
      </div>
      {vm.inPoint && (
        <p className={styles.hint}>開始 {timeText(vm.inPoint.time)}。終わりで O を押してください</p>
      )}
      {vm.message && <p role="alert">{vm.message}</p>}
      <p className={styles.keys}>
        <kbd>,</kbd> <kbd>.</kbd> コマ送り <kbd>←</kbd> <kbd>→</kbd> 1秒
        <kbd>B</kbd> ボール <kbd>C</kbd> 見逃し <kbd>S</kbd> 空振り <kbd>F</kbd> ファウル
        <kbd>H</kbd> 打球
        <kbd>Ctrl</kbd>+<kbd>Z</kbd> 元に戻す
      </p>
    </section>
  );
};
