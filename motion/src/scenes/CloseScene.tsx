import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { LogoLockup } from "../components/LogoLockup";
import { COPY, DEMO_URL } from "../copy";
import { fontFamily } from "../fonts";
import { COLORS } from "../theme";

export const CloseScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 16, stiffness: 90 } });
  const url = interpolate(frame, [12, 28], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", opacity: enter, transform: `translateY(${(1 - enter) * 20}px)` }}>
        <LogoLockup mark={120} word={28} />
        <div
          style={{
            marginTop: 36,
            fontFamily,
            fontWeight: 600,
            fontSize: 40,
            color: COLORS.white,
          }}
        >
          {COPY.closeLead}
        </div>
        <div
          style={{
            marginTop: 28,
            fontFamily,
            fontWeight: 600,
            fontSize: 34,
            color: COLORS.cyan,
            background: "rgba(0,171,253,0.1)",
            border: "1px solid rgba(0,171,253,0.45)",
            borderRadius: 999,
            padding: "16px 32px",
            opacity: url,
          }}
        >
          {DEMO_URL}
        </div>
      </div>
    </AbsoluteFill>
  );
};
