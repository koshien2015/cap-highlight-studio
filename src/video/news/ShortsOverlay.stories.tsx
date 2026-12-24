import type { Meta, StoryObj } from "@storybook/react-vite";
import { newsSettings } from "../../core/newsDefaults";
import { PORTRAIT } from "../../core/shorts";
import { projectOf } from "../../core/testing";
import { ShortsOverlay } from "./ShortsOverlay";

const meta: Meta<typeof ShortsOverlay> = {
  title: "video/ShortsOverlay",
  component: ShortsOverlay,
  decorators: [
    (Story) => (
      <div style={{ position: "relative", ...PORTRAIT, background: "#b98a4a" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    logoUrl: () => "",
    project: {
      ...projectOf(),
      output: { ...PORTRAIT, fps: 30 },
      teams: {
        first: { name: "青空", shortName: "青空", color: "#1d6fd1" },
        last: { name: "若葉", shortName: "若葉", color: "#2d9a4b" },
      },
      news: { ...newsSettings(), round: "春季リーグ6週目", heading: "二死満塁から、逆転サヨナラ" },
    },
  },
};
export default meta;
type Story = StoryObj<typeof ShortsOverlay>;

const now = { inning: 4, half: "bottom", outs: 2, bases: [true, true, true] } as const;
const score = { first: "7", last: "5", band: null, final: null };

export const Caption: Story = {
  name: "説明",
  args: { display: { ...score, now: { ...now, bases: [true, true, true] }, caption: "二死満塁" } },
};
export const Final: Story = {
  name: "最終スコア",
  args: {
    display: {
      ...score,
      now: null,
      caption: "",
      last: "8x",
      final: { first: "7", last: "8x", winner: "last" },
    },
  },
};
