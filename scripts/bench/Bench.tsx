import { Video } from "@remotion/media";
import { AbsoluteFill, Composition, registerRoot, useCurrentFrame } from "remotion";

type Props = { src: string; durationInFrames: number; fps: number };

const Bench = ({ src }: Props) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      <Video src={src} style={{ width: "100%", height: "100%" }} />
      <div
        style={{
          position: "absolute",
          left: 1470,
          top: 735,
          width: 435,
          height: 335,
          background: "#404040",
          color: "white",
          fontSize: 60,
          fontFamily: "sans-serif",
        }}
      >
        計測 {frame}
      </div>
    </AbsoluteFill>
  );
};

registerRoot(() => (
  <Composition
    id="Bench"
    component={Bench}
    width={1920}
    height={1080}
    fps={30}
    durationInFrames={300}
    defaultProps={{ src: "", durationInFrames: 300, fps: 30 }}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.durationInFrames,
      fps: props.fps,
    })}
  />
));
