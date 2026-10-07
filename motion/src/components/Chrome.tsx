import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { LogoLockup } from "./LogoLockup";
import { fontFamily } from "../fonts";
import { COLORS, TOTAL_FRAMES } from "../theme";

export const TopBrand = () => {
  return (
    <div style={{ position: "absolute", top: 52, left: 72, zIndex: 3 }}>
      <LogoLockup mark={64} word={20} />
    </div>
  );
};

export const Kicker = ({ children }: { children: string }) => {
  return (
    <div
      style={{
        fontFamily,
        fontWeight: 600,
        fontSize: 18,
        letterSpacing: "0.32em",
        textTransform: "uppercase",
        color: COLORS.magenta,
        marginBottom: 18,
      }}
    >
      {children}
    </div>
  );
};

export const Progress = () => {
  const frame = useCurrentFrame();
  const width = interpolate(frame, [0, TOTAL_FRAMES], [0, 100], {
    extrapolateRight: "clamp",
  });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 6,
          background: "rgba(255,255,255,0.06)",
        }}
      >
        <div
          style={{
            width: `${width}%`,
            height: "100%",
            background: `linear-gradient(90deg, ${COLORS.magenta}, ${COLORS.pink})`,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
