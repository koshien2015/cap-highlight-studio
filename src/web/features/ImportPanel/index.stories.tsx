import type { Meta, StoryObj } from "@storybook/react-vite";
import { createProject } from "../../../core/schema";
import { projectOf } from "../../../core/testing";
import { ImportPanel } from ".";

const meta: Meta<typeof ImportPanel> = {
  title: "web/ImportPanel",
  component: ImportPanel,
  args: { project: createProject("決勝"), onImport: async () => undefined },
};
export default meta;
export const Before: StoryObj<typeof ImportPanel> = { name: "取り込み前" };
export const After: StoryObj<typeof ImportPanel> = {
  name: "取り込み済み",
  args: { project: projectOf() },
};
