import type { Meta, StoryObj } from "@storybook/react-vite";
import { findIssues } from "../../../core/checks";
import { projectOf, scene } from "../../../core/testing";
import { fakeClient, withClient } from "../../testing";
import { ExportPanel } from ".";

const project = projectOf([scene({ clips: [] })]);
const meta: Meta<typeof ExportPanel> = {
  title: "web/ExportPanel",
  component: ExportPanel,
  decorators: [
    (Story) =>
      withClient(fakeClient(project, { issues: async () => findIssues(project) }), <Story />),
  ],
  args: { slug: "x", project, saveState: "saved", sceneId: "s1", onSelectScene: () => undefined },
};
export default meta;
export const WithError: StoryObj<typeof ExportPanel> = { name: "要修正あり" };
