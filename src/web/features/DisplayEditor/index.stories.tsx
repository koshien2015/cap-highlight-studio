import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf, scene } from "../../../core/testing";
import { DisplayEditor } from ".";

const meta: Meta<typeof DisplayEditor> = {
  title: "web/DisplayEditor",
  component: DisplayEditor,
  args: {
    project: projectOf(),
    scene: scene(),
    position: { sourceId: "v1", time: 22 },
    onUpdate: () => undefined,
  },
};
export default meta;
export const AfterResult: StoryObj<typeof DisplayEditor> = { name: "打席結果の後" };
export const MidAtBat: StoryObj<typeof DisplayEditor> = {
  name: "打席の途中",
  args: { position: { sourceId: "v1", time: 12 } },
};
