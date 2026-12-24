import { CommitInput } from "../../components/CommitInput";
import styles from "./index.module.css";
import { useProjectSettings, type ProjectSettingsProps } from "./useProjectSettings";

const SIDES = [
  { side: "first", label: "先攻" },
  { side: "last", label: "後攻" },
] as const;

export const ProjectSettings = (props: ProjectSettingsProps) => {
  const { teams, eventTitle } = props.project;
  const vm = useProjectSettings(props);
  return (
    <section>
      <h2>チーム</h2>
      {SIDES.map(({ side, label }) => (
        <div key={side} className={styles.team}>
          <strong>{teams[side].name}</strong>
          <label>
            {label}の略称
            <CommitInput
              value={teams[side].shortName}
              onCommit={(shortName) => vm.setTeam(side, { shortName })}
            />
          </label>
          <label>
            {label}の色
            <CommitInput
              type="color"
              value={teams[side].color}
              onCommit={(color) => vm.setTeam(side, { color })}
            />
          </label>
          <label>
            {label}のロゴ（画像の場所）
            <CommitInput
              placeholder="なし"
              value={teams[side].logo ?? ""}
              onCommit={(logo) => vm.setLogo(side, logo)}
            />
          </label>
        </div>
      ))}
      <h2>大会名</h2>
      <div className={styles.fields}>
        <label>
          大会名（1行目）
          <CommitInput value={eventTitle.main} onCommit={(main) => vm.setEventTitle({ main })} />
        </label>
        <label>
          大会名（2行目）
          <CommitInput value={eventTitle.sub} onCommit={(sub) => vm.setEventTitle({ sub })} />
        </label>
      </div>
      <h2>球種の文字</h2>
      <div className={styles.types}>
        {vm.pitchTypes.map((t) => (
          <label key={t.key}>
            {t.name}
            <CommitInput value={t.label} onCommit={(label) => vm.setPitchType(t.key, label)} />
          </label>
        ))}
      </div>
    </section>
  );
};
