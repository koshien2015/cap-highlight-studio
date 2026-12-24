import type { ReactNode } from "react";
import type { Field } from "../../../core/fix";
import { RESULT_LABELS } from "../../../core/labels";
import { CommitInput } from "../../components/CommitInput";
import styles from "./index.module.css";
import { useDisplayEditor, type DisplayEditorProps } from "./useDisplayEditor";

const BASES = ["一塁", "二塁", "三塁"];

export const DisplayEditor = (props: DisplayEditorProps) => {
  const vm = useDisplayEditor(props);
  const { display, atBat } = vm;

  const row = (field: Field, label: string, children: ReactNode) => (
    <div role="group" aria-label={label} className={styles.row}>
      <span className={styles.label}>{label}</span>
      <span className={styles.inputs}>{children}</span>
      {vm.scope === "game" && !vm.isGame(field) && <small>このシーンだけ</small>}
      {vm.isFixed(field) && (
        <span className={styles.fixed}>
          修正済み <button onClick={() => vm.reset(field)}>元に戻す</button>
        </span>
      )}
    </div>
  );
  const playerSelect = (field: "pitcherId" | "batterId", label: string) => (
    <select
      aria-label={label}
      value={atBat?.[field] ?? ""}
      onChange={(e) => e.target.value !== "" && vm.setPlayer(field, Number(e.target.value))}
    >
      {atBat?.[field] == null && <option value="">なし</option>}
      {vm.players.map(([id, name]) => (
        <option key={id} value={id}>
          {name || "名前なし"}
        </option>
      ))}
    </select>
  );

  return (
    <section aria-label="表示の修正">
      <h2>今の表示を直す</h2>
      <fieldset className={styles.scope}>
        <legend>直す範囲</legend>
        <label>
          <input
            type="radio"
            name="scope"
            checked={vm.scope === "game"}
            onChange={() => vm.setScope("game")}
          />
          試合全体
        </label>
        <label>
          <input
            type="radio"
            name="scope"
            checked={vm.scope === "scene"}
            onChange={() => vm.setScope("scene")}
          />
          このシーンだけ
        </label>
      </fieldset>
      {row(
        "pitcherName",
        "投手",
        <>
          <CommitInput
            aria-label="投手の名前"
            value={display.pitcherName}
            onCommit={(v) => vm.setName("pitcherName", v)}
          />
          {vm.scope === "game" && playerSelect("pitcherId", "投手を選び直す")}
        </>,
      )}
      {row(
        "batterName",
        "打者",
        <>
          <CommitInput
            aria-label="打者の名前"
            value={display.batterName}
            onCommit={(v) => vm.setName("batterName", v)}
          />
          {vm.scope === "game" && playerSelect("batterId", "打者を選び直す")}
        </>,
      )}
      {row(
        "orderLabel",
        "打順",
        <CommitInput
          aria-label="打順の文字"
          value={display.orderLabel}
          onCommit={(v) => vm.setText("orderLabel", v)}
        />,
      )}
      {row(
        "pitchType",
        "球種",
        <CommitInput
          aria-label="球種の文字"
          value={display.pitchType}
          onCommit={(v) => vm.setText("pitchType", v)}
        />,
      )}
      {row(
        "scoreFirst",
        "先攻の得点",
        <CommitInput
          aria-label="先攻の得点"
          inputMode="numeric"
          value={String(display.scoreFirst)}
          onCommit={(v) => vm.setNumber("scoreFirst", v)}
        />,
      )}
      {row(
        "scoreLast",
        "後攻の得点",
        <CommitInput
          aria-label="後攻の得点"
          inputMode="numeric"
          value={String(display.scoreLast)}
          onCommit={(v) => vm.setNumber("scoreLast", v)}
        />,
      )}
      {row(
        "outs",
        "アウト",
        <select
          aria-label="アウトの数"
          value={display.outs}
          onChange={(e) => vm.setNumber("outs", e.target.value)}
        >
          {[0, 1, 2, 3].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>,
      )}
      {row(
        "bases",
        "走者",
        BASES.map((name, i) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={display.bases[i]}
              disabled={display.outs === 3}
              onChange={() => vm.toggleBase(i)}
            />
            {name}
          </label>
        )),
      )}
      {row(
        "status",
        vm.isGame("status") ? "打席結果" : "カウント・結果",
        vm.isGame("status") ? (
          <select
            aria-label="打席結果"
            value={atBat?.resultCode ?? ""}
            onChange={(e) => e.target.value !== "" && vm.setResult(Number(e.target.value))}
          >
            {(atBat?.resultCode == null || !RESULT_LABELS[atBat.resultCode]) && (
              <option value={atBat?.resultCode ?? ""}>なし</option>
            )}
            {Object.entries(RESULT_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        ) : (
          <CommitInput
            aria-label="カウント・結果の文字"
            value={display.status}
            onCommit={(v) => vm.setText("status", v)}
          />
        ),
      )}
    </section>
  );
};
