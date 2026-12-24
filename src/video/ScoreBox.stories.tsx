import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ScoreDisplay } from "../core/display";
import { ScoreBox } from "./ScoreBox";

const base: ScoreDisplay = {
  pitcherName: "投手",
  batterName: "打者",
  orderLabel: "3.",
  pitchType: "",
  scoreFirst: 0,
  scoreLast: 0,
  bases: [false, true, false],
  half: "top",
  inning: 1,
  outs: 1,
  status: "",
  statusKind: "none",
  overridden: [],
};

const meta: Meta<typeof ScoreBox> = {
  title: "video/ScoreBox",
  component: ScoreBox,
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: 1920, height: 1080, background: "#d9912b" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    display: base,
    teams: {
      first: { name: "先攻", shortName: "先攻チーム", color: "#a000ff" },
      last: { name: "後攻", shortName: "後攻", color: "#00a8ff" },
    },
  },
};
export default meta;
type Story = StoryObj<typeof ScoreBox>;

export const BeforePitch: Story = { name: "打席前" };
export const PitchType: Story = {
  name: "球種表示中",
  args: { display: { ...base, pitchType: "Cutter", status: "1-0", statusKind: "count" } },
};
export const Result: Story = {
  name: "結果",
  args: {
    display: { ...base, pitchType: "Cutter", scoreFirst: 1, status: "2BH", statusKind: "result" },
  },
};
export const BasesLoaded: Story = {
  name: "満塁",
  args: {
    display: { ...base, half: "bottom", inning: 6, bases: [true, true, true], scoreLast: 12 },
  },
};
export const LongName: Story = {
  name: "長い名前",
  args: {
    display: {
      ...base,
      pitcherName: "とても長い名前の投手さん",
      batterName: "長い名前の打者",
      pitchType: "Two-seam",
    },
  },
};
