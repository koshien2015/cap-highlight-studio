import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf, scene } from "../../../core/testing";
import { PitchList } from ".";

const meta: Meta<typeof PitchList> = {
  title: "web/PitchList",
  component: PitchList,
  args: {
    project: projectOf(),
    scene: scene(),
    position: { sourceId: "v1", time: 21 },
    selectedPitch: 0,
    onSelectPitch: () => undefined,
    onSeek: () => undefined,
    onUpdateScene: () => undefined,
  },
};
export default meta;
export const Default: StoryObj<typeof PitchList> = { name: "2球" };
export const Empty: StoryObj<typeof PitchList> = {
  name: "入力前",
  args: { scene: scene({ clips: [], pitches: [] }) },
};
