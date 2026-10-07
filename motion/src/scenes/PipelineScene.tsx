import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Kicker, TopBrand } from "../components/Chrome";
import { STEPS } from "../copy";
import { fontFamily } from "../fonts";
import { COLORS } from "../theme";

const STEP_FRAMES = 150;

export const PipelineScene = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const index = Math.min(STEPS.length - 1, Math.floor(frame / STEP_FRAMES));
  const local = frame - index * STEP_FRAMES;
  const step = STEPS[index];
  const enter = spring({ frame: local, fps, config: { damping: 16, stiffness: 110 } });
  const score = interpolate(local, [12, 48], [0, 90], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ padding: "148px 72px 72px" }}>
      <TopBrand />
      <div style={{ display: "flex", gap: 36, height: "100%" }}>
        <div style={{ width: 430, paddingTop: 8, flexShrink: 0 }}>
          <Kicker>Pipeline</Kicker>
          {STEPS.map((item, i) => {
            const active = i === index;
            const done = i < index;
            return (
              <div
                key={item.n}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  marginBottom: 18,
                  opacity: active ? 1 : done ? 0.72 : 0.38,
                }}
              >
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 14,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily,
                    fontWeight: 700,
                    fontSize: 16,
                    color: active ? "#1a0610" : COLORS.white,
                    background: active ? COLORS.magenta : done ? "rgba(228,29,138,0.28)" : "rgba(255,255,255,0.06)",
                  }}
                >
                  {item.n}
                </div>
                <div
                  style={{
                    fontFamily,
                  fontWeight: active ? 600 : 500,
                  fontSize: 22,
                  lineHeight: 1.2,
                  maxWidth: 340,
                  color: COLORS.white,
                  }}
                >
                  {item.title}
                </div>
              </div>
            );
          })}
        </div>
        <div
          style={{
            flex: 1,
            borderRadius: 36,
            background: "rgba(24, 22, 32, 0.9)",
            border: "1px solid rgba(255,255,255,0.08)",
            padding: "64px 64px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            opacity: enter,
            transform: `translateY(${(1 - enter) * 22}px)`,
            boxShadow: "0 30px 80px rgba(0,0,0,0.35)",
          }}
        >
          <div
            style={{
              fontFamily,
              fontWeight: 600,
              letterSpacing: "0.24em",
              fontSize: 16,
              color: COLORS.cyan,
              textTransform: "uppercase",
              marginBottom: 18,
            }}
          >
            Step {step.n}
          </div>
          <div
            style={{
              fontFamily,
              fontWeight: 700,
              fontSize: 68,
              letterSpacing: "-0.035em",
              color: COLORS.white,
              lineHeight: 1.02,
              marginBottom: 24,
            }}
          >
            {step.title}
          </div>
          <div style={{ fontFamily, fontSize: 32, lineHeight: 1.35, color: COLORS.body, fontWeight: 500, maxWidth: 860 }}>
            {step.body}
          </div>
          {index === 3 ? (
            <div style={{ marginTop: 36, display: "flex", alignItems: "center", gap: 18 }}>
              <div style={{ width: 420, height: 14, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                <div style={{ width: `${score}%`, height: "100%", background: `linear-gradient(90deg, ${COLORS.magenta}, ${COLORS.pink})` }} />
              </div>
              <div style={{ fontFamily, fontWeight: 700, fontSize: 28, color: COLORS.white }}>{Math.round(score)} / 90</div>
            </div>
          ) : null}
          {index === 4 ? (
            <div
              style={{
                marginTop: 36,
                alignSelf: "flex-start",
                fontFamily,
                fontWeight: 650,
                fontSize: 22,
                color: COLORS.white,
                background: "rgba(228,29,138,0.18)",
                border: `1px solid ${COLORS.magenta}`,
                borderRadius: 999,
                padding: "12px 22px",
              }}
            >
              Held for human review
            </div>
          ) : null}
          {index === 5 ? (
            <div style={{ display: "flex", gap: 14, marginTop: 36, flexWrap: "wrap" }}>
              {["Shopify draft", "Sheet write-back", "Database snapshot"].map((chip) => (
                <div
                  key={chip}
                  style={{
                    fontFamily,
                    fontWeight: 600,
                    fontSize: 22,
                    color: COLORS.white,
                    borderRadius: 999,
                    padding: "12px 20px",
                    background: "rgba(0,171,253,0.12)",
                    border: "1px solid rgba(0,171,253,0.45)",
                  }}
                >
                  {chip}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
