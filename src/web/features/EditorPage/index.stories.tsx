import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf } from "../../../core/testing";
import { fakeClient, withClient } from "../../testing";
import { EditorPage } from ".";

const meta: Meta<typeof EditorPage> = {
  title: "web/EditorPage",
  component: EditorPage,
  decorators: [(Story) => withClient(fakeClient(projectOf()), <Story />)],
  args: { slug: "x", onClose: () => undefined },
};
export default meta;
export const Default: StoryObj<typeof EditorPage> = { name: "編集画面" };
