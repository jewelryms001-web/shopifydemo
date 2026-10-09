import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COLORS } from "../theme";

export const Background = () => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 48) * 28;
  const rise = Math.cos(frame / 70) * 18;

  return (
    <AbsoluteFill style={{ background: COLORS.bg, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `
            radial-gradient(980px 720px at ${72 + drift * 0.15}% ${-8 + rise * 0.1}%, rgba(14, 67, 238, 0.48), transparent 62%),
            radial-gradient(860px 640px at ${8 - drift * 0.1}% 112%, rgba(228, 29, 138, 0.32), transparent 58%),
            radial-gradient(720px 520px at 48% 42%, rgba(3, 41, 112, 0.62), transparent 70%)
          `,
        }}
      />
      <svg
        width="1920"
        height="1080"
        viewBox="0 0 1920 1080"
        style={{ position: "absolute", inset: 0, opacity: 0.45 }}
      >
        <defs>
          <linearGradient id="wave" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={COLORS.blue} stopOpacity="0.15" />
            <stop offset="1" stopColor={COLORS.cyan} stopOpacity="0.55" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => {
          const y = 180 + i * 190 + Math.sin((frame + i * 20) / 36) * 16;
          return (
            <path
              key={i}
              d={`M -40 ${y} C 280 ${y - 80}, 620 ${y + 90}, 980 ${y} S 1600 ${y - 70}, 1980 ${y + 20}`}
              fill="none"
              stroke="url(#wave)"
              strokeWidth={1.4}
              opacity={0.35 + i * 0.08}
            />
          );
        })}
      </svg>
      <AbsoluteFill
        style={{
          opacity: 0.22,
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
          backgroundSize: "88px 88px",
          maskImage: "radial-gradient(ellipse at center, black 15%, transparent 72%)",
        }}
      />
    </AbsoluteFill>
  );
};
