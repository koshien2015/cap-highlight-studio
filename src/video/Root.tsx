import { Composition } from "remotion";
import { createProject } from "../core/schema";
import { buildTimeline } from "../core/timeline";
import { Highlight } from "./Highlight";
import { COMPOSITION_ID, selectScenes, type HighlightProps } from "./props";

const defaultProps: HighlightProps = {
  project: createProject(""),
  mediaBaseUrl: "",
  variant: "original",
};

export const Root = () => (
  <Composition
    id={COMPOSITION_ID}
    component={Highlight}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={1}
    defaultProps={defaultProps}
    calculateMetadata={({ props }) => ({
      ...props.project.output,
      durationInFrames: Math.max(
        1,
        buildTimeline(selectScenes(props.project, props.sceneId)).durationInFrames,
      ),
    })}
  />
);
