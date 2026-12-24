import { memo } from "react";
import type { SaveState } from "../../store/EditorStore";
import { AtBatList } from "../AtBatList";
import { ClipEditor } from "../ClipEditor";
import { DisplayEditor } from "../DisplayEditor";
import { ExportPanel } from "../ExportPanel";
import { ImportPanel } from "../ImportPanel";
import { PitchList } from "../PitchList";
import { PreviewPlayer } from "../PreviewPlayer";
import { ProjectSettings } from "../ProjectSettings";
import { ScenarioEditor } from "../ScenarioEditor";
import { SourcePicker } from "../SourcePicker";
import styles from "./index.module.css";
import { useEditorPage, type Tab, type View } from "./useEditorPage";

const SAVE_TEXT: Record<SaveState, string> = {
  saved: "保存済み",
  saving: "保存中…",
  invalid: "保存できない入力があります",
  conflict: "外で変更されました",
  offline: "サーバーに接続できません。つながり次第、保存します",
};
const TABS: { id: Tab; label: string }[] = [
  { id: "setup", label: "動画と試合" },
  { id: "scenario", label: "シナリオ" },
  { id: "edit", label: "編集" },
  { id: "settings", label: "表示の設定" },
  { id: "export", label: "書き出し" },
];
const VIEWS: { id: View; label: string }[] = [
  { id: "cut", label: "カット" },
  { id: "scene", label: "できあがり（このシーン）" },
  { id: "whole", label: "できあがり（全体）" },
];

// 再生中は毎コマ描き直すので、変わらない一覧は省く
const MemoAtBatList = memo(AtBatList);

export const EditorPage = ({ slug, onClose }: { slug: string; onClose: () => void }) => {
  const vm = useEditorPage(slug);
  const { project, scene } = vm;
  if (!project)
    return (
      <main className={styles.message}>
        <p role={vm.loadError ? "alert" : "status"}>{vm.loadError ?? "読み込み中…"}</p>
        <ul>
          {vm.errors.map((e) => (
            <li key={e.path + e.message}>
              {e.path}: {e.message}
            </li>
          ))}
        </ul>
        <button onClick={onClose}>一覧へ</button>
      </main>
    );
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <button onClick={onClose}>一覧へ</button>
        <h1>{project.title}</h1>
        <div role="tablist" className={styles.tabs}>
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={vm.tab === t.id}
              onClick={() => vm.setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button disabled={!vm.canUndo} onClick={vm.undo}>
          元に戻す
        </button>
        <button disabled={!vm.canRedo} onClick={vm.redo}>
          やり直す
        </button>
        <span role="status" data-state={vm.saveState} className={styles.save}>
          {SAVE_TEXT[vm.saveState]}
        </span>
      </header>
      {vm.saveState === "conflict" && (
        <div role="alert" className={styles.banner}>
          この画面の外で、編集データが変わりました。どちらを残しますか
          <button onClick={() => void vm.resolveConflict("mine")}>
            この画面の内容で上書きする
          </button>
          <button onClick={() => void vm.resolveConflict("theirs")}>外の変更を読み込む</button>
        </div>
      )}
      {vm.saveState === "invalid" && (
        <ul role="alert" className={styles.banner}>
          {vm.errors.map((e) => (
            <li key={e.path + e.message}>
              {e.path}: {e.message}
            </li>
          ))}
        </ul>
      )}
      {vm.tab === "setup" && (
        <main className={styles.setup}>
          <ImportPanel project={project} onImport={vm.importGame} />
          <SourcePicker
            slug={slug}
            project={project}
            onAdd={vm.addSource}
            onRelink={vm.relinkSource}
            onRemove={vm.removeSource}
          />
        </main>
      )}
      {vm.tab === "scenario" && (
        <main className={styles.setup}>
          <ScenarioEditor
            project={project}
            position={vm.position}
            onUpdate={vm.update}
            onDraft={vm.draftScenario}
            onSelectScene={vm.selectScene}
          />
        </main>
      )}
      {vm.tab === "settings" && (
        <main className={styles.setup}>
          <ProjectSettings project={project} onUpdate={vm.update} />
        </main>
      )}
      {vm.tab === "export" && (
        <main className={styles.setup}>
          <ExportPanel
            slug={slug}
            project={project}
            saveState={vm.saveState}
            sceneId={scene?.id ?? null}
            onSelectScene={vm.selectScene}
          />
        </main>
      )}
      {vm.tab === "edit" && (
        <div className={styles.columns}>
          <aside className={styles.side}>
            <MemoAtBatList
              project={project}
              selectedSceneId={scene?.id ?? null}
              onSelect={vm.selectScene}
              onUpdate={vm.replaceProject}
            />
          </aside>
          <main className={styles.center}>
            <div role="group" aria-label="表示" className={styles.views}>
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  aria-pressed={vm.view === v.id}
                  disabled={!scene && v.id !== "whole"}
                  onClick={() => vm.changeView(v.id)}
                >
                  {v.label}
                </button>
              ))}
            </div>
            {vm.view !== "whole" && !scene && <p>左の一覧で、使う打席を選んでください</p>}
            {vm.view === "cut" && scene && (
              <ClipEditor
                slug={slug}
                project={project}
                scene={scene}
                selectedPitch={vm.selectedPitch}
                seek={vm.seek}
                onSelectPitch={vm.setSelectedPitch}
                onUpdateScene={vm.updateScene}
                onPosition={vm.onPosition}
                onUndo={vm.undo}
                onRedo={vm.redo}
              />
            )}
            {(vm.view === "whole" || (vm.view === "scene" && scene)) && (
              <PreviewPlayer
                key={vm.view === "whole" ? "whole" : scene?.id}
                slug={slug}
                project={project}
                sceneId={vm.view === "whole" ? undefined : scene?.id}
                onPosition={vm.onPlayed}
                onUndo={vm.undo}
                onRedo={vm.redo}
              />
            )}
          </main>
          <aside className={styles.side}>
            {scene && (
              <>
                <PitchList
                  project={project}
                  scene={scene}
                  position={vm.position}
                  selectedPitch={vm.selectedPitch}
                  onSelectPitch={vm.setSelectedPitch}
                  onSeek={vm.goTo}
                  onUpdateScene={vm.updateScene}
                />
                <DisplayEditor
                  project={project}
                  scene={scene}
                  position={vm.position}
                  onUpdate={vm.update}
                />
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
