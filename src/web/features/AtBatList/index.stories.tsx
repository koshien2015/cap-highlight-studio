import type { Meta, StoryObj } from "@storybook/react-vite";
import { atBat, projectOf, scene } from "../../../core/testing";
import { AtBatList } from ".";

const meta: Meta<typeof AtBatList> = {
  title: "web/AtBatList",
  component: AtBatList,
  args: {
    project: projectOf(
      [scene()],
      [
        atBat(),
        atBat({ id: "last-1-1", half: "bottom", order: 1, resultCode: 1, hasAdvance: true }),
      ],
    ),
    selectedSceneId: "s1",
    onSelect: () => undefined,
    onUpdate: () => undefined,
  },
};
export default meta;
export const Default: StoryObj<typeof AtBatList> = { name: "打席の一覧" };
export const Empty: StoryObj<typeof AtBatList> = {
  name: "取り込み前",
  args: { project: { ...projectOf([]), game: null } },
};
