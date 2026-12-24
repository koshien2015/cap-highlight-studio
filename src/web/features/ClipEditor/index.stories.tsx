import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf, scene } from "../../../core/testing";
import { ClipEditor } from ".";

const meta: Meta<typeof ClipEditor> = {
  title: "web/ClipEditor",
  component: ClipEditor,
  args: {
    slug: "x",
    project: projectOf(),
    scene: scene(),
    selectedPitch: 0,
    seek: null,
    onSelectPitch: () => undefined,
    onUpdateScene: () => undefined,
    onPosition: () => undefined,
    onUndo: () => undefined,
    onRedo: () => undefined,
  },
};
export default meta;
export const Default: StoryObj<typeof ClipEditor> = { name: "範囲と投球（動画なし）" };
