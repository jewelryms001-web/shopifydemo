import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { LogoMark } from "../components/LogoLockup";
import { COPY } from "../copy";
import { fontFamily } from "../fonts";
import { COLORS } from "../theme";

export const TitleScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logo = spring({ frame, fps, config: { damping: 16, stiffness: 90 } });
  const text = spring({ frame: frame - 12, fps, config: { damping: 18, stiffness: 80 } });
  const sub = interpolate(frame, [28, 50], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", padding: "0 140px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 56, transform: `scale(${0.92 + logo * 0.08})`, opacity: logo }}>
        <LogoMark size={168} />
        <div style={{ opacity: text, transform: `translateY(${(1 - text) * 24}px)` }}>
          <div
            style={{
              fontFamily,
              fontWeight: 600,
              fontSize: 20,
              letterSpacing: "0.34em",
              textTransform: "uppercase",
              color: COLORS.magenta,
              marginBottom: 22,
            }}
          >
            {COPY.eyebrow}
          </div>
          <div
            style={{
              fontFamily,
              fontWeight: 700,
              fontSize: 84,
              lineHeight: 0.98,
              letterSpacing: "-0.035em",
              color: COLORS.white,
              maxWidth: 1180,
            }}
          >
            {COPY.title}
          </div>
          <div
            style={{
              marginTop: 28,
              fontFamily,
              fontWeight: 500,
              fontSize: 32,
              color: COLORS.body,
              opacity: sub,
              maxWidth: 980,
            }}
          >
            {COPY.catalog}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
