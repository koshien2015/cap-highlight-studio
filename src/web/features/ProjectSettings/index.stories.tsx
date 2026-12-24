import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf } from "../../../core/testing";
import { ProjectSettings } from ".";

const meta: Meta<typeof ProjectSettings> = {
  title: "web/ProjectSettings",
  component: ProjectSettings,
  args: { project: projectOf(), onUpdate: () => undefined },
};
export default meta;
export const Default: StoryObj<typeof ProjectSettings> = { name: "表示の設定" };
