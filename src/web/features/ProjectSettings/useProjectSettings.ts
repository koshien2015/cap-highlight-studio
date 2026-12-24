import { DEFAULT_PITCH_TYPE_LABELS } from "../../../core/labels";
import { omit } from "../../../core/omit";
import type { Project, Team } from "../../../core/schema";

export type ProjectSettingsProps = {
  project: Project;
  onUpdate: (fn: (project: Project) => Project) => void;
};

export const useProjectSettings = ({ project, onUpdate }: ProjectSettingsProps) => ({
  pitchTypes: Object.entries(DEFAULT_PITCH_TYPE_LABELS).map(([key, name]) => ({
    key,
    name: name || "不明",
    label: project.pitchTypeLabels[key] ?? name,
  })),
  setTeam: (side: "first" | "last", patch: Partial<Team>) =>
    onUpdate((p) => ({ ...p, teams: { ...p.teams, [side]: { ...p.teams[side], ...patch } } })),
  /** 「パスのコピー」で付く " は外す。空ならロゴなしにする */
  setLogo: (side: "first" | "last", text: string) =>
    onUpdate((p) => {
      const logo = text.trim().replace(/^"(.*)"$/, "$1");
      const team = omit(p.teams[side], "logo");
      return { ...p, teams: { ...p.teams, [side]: logo ? { ...team, logo } : team } };
    }),
  setEventTitle: (patch: Partial<Project["eventTitle"]>) =>
    onUpdate((p) => ({ ...p, eventTitle: { ...p.eventTitle, ...patch } })),
  setPitchType: (key: string, label: string) =>
    onUpdate((p) => {
      const rest = omit(p.pitchTypeLabels, key);
      const isDefault = label === DEFAULT_PITCH_TYPE_LABELS[key];
      return { ...p, pitchTypeLabels: isDefault ? rest : { ...rest, [key]: label } };
    }),
});
