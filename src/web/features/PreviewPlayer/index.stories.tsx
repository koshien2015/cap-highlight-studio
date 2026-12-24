import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf } from "../../../core/testing";
import { PreviewPlayer } from ".";

const meta: Meta<typeof PreviewPlayer> = {
  title: "web/PreviewPlayer",
  component: PreviewPlayer,
  args: {
    slug: "x",
    project: projectOf([]),
    onPosition: () => undefined,
    onUndo: () => undefined,
    onRedo: () => undefined,
  },
};
export default meta;
export const Empty: StoryObj<typeof PreviewPlayer> = { name: "範囲なし" };
