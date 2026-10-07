import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from "remotion";
import { Background } from "./components/Background";
import { Progress } from "./components/Chrome";
import { CloseScene } from "./scenes/CloseScene";
import { InfraScene } from "./scenes/InfraScene";
import { JobScene } from "./scenes/JobScene";
import { PipelineScene } from "./scenes/PipelineScene";
import { TitleScene } from "./scenes/TitleScene";
import { SCENES } from "./theme";

const Fade = ({
  children,
  duration,
  fadeOut = true,
}: {
  children: ReactNode;
  duration: number;
  fadeOut?: boolean;
}) => {
  const frame = useCurrentFrame();
  const opacity = fadeOut
    ? interpolate(frame, [0, 10, duration - 8, duration], [0, 1, 1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : interpolate(frame, [0, 10], [0, 1], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      });
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};

export const Film = () => {
  return (
    <AbsoluteFill>
      <Background />
      <Sequence from={SCENES.title.from} durationInFrames={SCENES.title.duration}>
        <Fade duration={SCENES.title.duration}>
          <TitleScene />
        </Fade>
      </Sequence>
      <Sequence from={SCENES.job.from} durationInFrames={SCENES.job.duration}>
        <Fade duration={SCENES.job.duration}>
          <JobScene />
        </Fade>
      </Sequence>
      <Sequence from={SCENES.pipeline.from} durationInFrames={SCENES.pipeline.duration}>
        <Fade duration={SCENES.pipeline.duration}>
          <PipelineScene />
        </Fade>
      </Sequence>
      <Sequence from={SCENES.infra.from} durationInFrames={SCENES.infra.duration}>
        <Fade duration={SCENES.infra.duration}>
          <InfraScene />
        </Fade>
      </Sequence>
      <Sequence from={SCENES.close.from} durationInFrames={SCENES.close.duration}>
        <Fade duration={SCENES.close.duration} fadeOut={false}>
          <CloseScene />
        </Fade>
      </Sequence>
      <Progress />
    </AbsoluteFill>
  );
};
