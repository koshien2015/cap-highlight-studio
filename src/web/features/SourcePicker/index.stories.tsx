import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf } from "../../../core/testing";
import { fakeClient, withClient } from "../../testing";
import { SourcePicker } from ".";

const meta: Meta<typeof SourcePicker> = {
  title: "web/SourcePicker",
  component: SourcePicker,
  decorators: [(Story) => withClient(fakeClient(projectOf()), <Story />)],
  args: {
    slug: "x",
    project: projectOf(),
    onAdd: async () => undefined,
    onRelink: async () => undefined,
    onRemove: async () => undefined,
  },
};
export default meta;
export const Default: StoryObj<typeof SourcePicker> = { name: "動画の一覧" };
