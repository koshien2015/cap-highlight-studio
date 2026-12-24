import type { Meta, StoryObj } from "@storybook/react-vite";
import { projectOf } from "../../../core/testing";
import { fakeClient, withClient } from "../../testing";
import { ProjectList } from ".";

const client = fakeClient(projectOf(), {
  listProjects: async () => [
    { slug: "a", title: "春季大会 決勝", updatedAt: "2026-12-24T00:00:00Z" },
  ],
});
const meta: Meta<typeof ProjectList> = {
  title: "web/ProjectList",
  component: ProjectList,
  decorators: [(Story) => withClient(client, <Story />)],
  args: { onOpen: () => undefined },
};
export default meta;
export const Default: StoryObj<typeof ProjectList> = { name: "編集の一覧" };
