import type { Meta, StoryObj } from "@storybook/react-vite";
import { newsSettings, sceneNews } from "../../../core/newsDefaults";
import { projectOf, scene } from "../../../core/testing";
import { ScenarioEditor } from ".";

const meta: Meta<typeof ScenarioEditor> = {
  title: "web/ScenarioEditor",
  component: ScenarioEditor,
  args: {
    project: projectOf(),
    position: { sourceId: "v1", time: 0 },
    onUpdate: () => undefined,
    onDraft: async () => undefined,
    onSelectScene: () => undefined,
  },
};
export default meta;
type Story = StoryObj<typeof ScenarioEditor>;

export const Empty: Story = { name: "下書き前" };
export const Drafted: Story = {
  name: "下書き後",
  args: {
    project: {
      ...projectOf([
        scene({ news: sceneNews({ script: "原稿", tag: { who: "pitcher", label: "先発" } }) }),
      ]),
      news: { ...newsSettings(), heading: "見出し", round: "春季リーグ6週目" },
    },
  },
};
