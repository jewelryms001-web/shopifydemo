import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Kicker, TopBrand } from "../components/Chrome";
import { COPY } from "../copy";
import { fontFamily } from "../fonts";
import { COLORS } from "../theme";

export const InfraScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const box = spring({ frame, fps, config: { damping: 18, stiffness: 70 } });
  const perimeter = 3700;
  const draw = interpolate(frame, [8, 55], [perimeter, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ padding: "150px 100px 90px" }}>
      <TopBrand />
      <Kicker>{COPY.infraKicker}</Kicker>
      <div
        style={{
          fontFamily,
          fontWeight: 700,
          fontSize: 68,
          letterSpacing: "-0.035em",
          color: COLORS.white,
          lineHeight: 1.02,
          maxWidth: 1400,
        }}
      >
        {COPY.infraTitle}
      </div>
      <div
        style={{
          marginTop: 18,
          fontFamily,
          fontSize: 30,
          color: COLORS.body,
          fontWeight: 500,
          opacity: interpolate(frame, [16, 36], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }),
        }}
      >
        {COPY.infraBody}
      </div>
      <div style={{ marginTop: 48, opacity: box, transform: `scale(${0.96 + box * 0.04})` }}>
        <svg width="1520" height="390" viewBox="0 0 1520 390">
          <rect
            x="8"
            y="8"
            width="1504"
            height="374"
            rx="36"
            fill="rgba(24,22,32,0.72)"
            stroke={COLORS.magenta}
            strokeWidth="2.5"
            strokeDasharray={perimeter}
            strokeDashoffset={draw}
          />
          {COPY.infraPills.map((pill, i) => {
            const x = 180 + i * 420;
            const pop = spring({
              frame: frame - 24 - i * 8,
              fps,
              config: { damping: 14, stiffness: 120 },
            });
            return (
              <g key={pill} opacity={pop} transform={`translate(0 ${(1 - pop) * 16})`}>
                <rect x={x} y="130" width="300" height="120" rx="28" fill="rgba(228,29,138,0.12)" stroke="rgba(255,255,255,0.12)" />
                <text
                  x={x + 150}
                  y="202"
                  textAnchor="middle"
                  fill={COLORS.white}
                  fontFamily={fontFamily}
                  fontSize="36"
                  fontWeight="650"
                >
                  {pill}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </AbsoluteFill>
  );
};
