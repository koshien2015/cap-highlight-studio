import type { Meta, StoryObj } from "@storybook/react-vite";
import type { NewsDisplay } from "../../core/news";
import { newsSettings } from "../../core/newsDefaults";
import { atBat, projectOf } from "../../core/testing";
import { NewsOverlay } from "./NewsOverlay";

const none: NewsDisplay = {
  card: false,
  bars: true,
  tag: null,
  situation: null,
  band: null,
  final: null,
};
const project = projectOf([], [atBat(), atBat({ id: "last-1-1", half: "bottom", pitcherId: 3 })]);

const meta: Meta<typeof NewsOverlay> = {
  title: "video/NewsOverlay",
  component: NewsOverlay,
  decorators: [
    (Story) => (
      <div style={{ position: "relative", width: 1920, height: 1080, background: "#b98a4a" }}>
        <Story />
      </div>
    ),
  ],
  args: {
    logoUrl: () => "",
    project: {
      ...project,
      teams: {
        first: { name: "青空", shortName: "青空", color: "#1d6fd1" },
        last: { name: "若葉", shortName: "若葉", color: "#2d9a4b" },
      },
      news: {
        ...newsSettings(),
        round: "春季リーグ6週目",
        heading: "最終回の逆転劇",
        ranks: { first: "6位", last: "2位" },
      },
    },
  },
};
export default meta;
type Story = StoryObj<typeof NewsOverlay>;

export const MatchCard: Story = {
  name: "対戦カード",
  args: { display: { ...none, bars: false, card: true } },
};
export const Tag: Story = {
  name: "名前の札",
  args: {
    display: { ...none, tag: { side: "right", name: "山田", label: "先発/エース", team: "last" } },
  },
};
export const Situation: Story = {
  name: "走者と得点",
  args: {
    display: {
      ...none,
      tag: { side: "left", name: "長谷川", label: "中継ぎ", team: "last" },
      situation: {
        pitcherName: "",
        batterName: "",
        orderLabel: "",
        pitchType: "",
        scoreFirst: 5,
        scoreLast: 2,
        bases: [true, false, true],
        half: "top",
        inning: 4,
        outs: 2,
        status: "",
        statusKind: "none",
        overridden: [],
      },
    },
  },
};
export const Band: Story = {
  name: "得点の帯",
  args: {
    display: {
      ...none,
      band: {
        inning: 1,
        half: "top",
        name: "山田",
        label: "ホームラン",
        team: "first",
        first: "1",
        last: "0",
        scored: "first",
      },
    },
  },
};
export const BatteryError: Story = {
  name: "バッテリーエラー（サヨナラ）",
  args: {
    display: {
      ...none,
      band: {
        inning: 5,
        half: "bottom",
        name: "",
        label: "バッテリーエラー",
        team: "last",
        first: "10",
        last: "11x",
        scored: "last",
      },
    },
  },
};
export const Final: Story = {
  name: "最終スコア",
  args: { display: { ...none, final: { first: "10", last: "11x", winner: "last" } } },
};
