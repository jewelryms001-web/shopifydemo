import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Kicker, TopBrand } from "../components/Chrome";
import { COPY } from "../copy";
import { fontFamily } from "../fonts";
import { COLORS } from "../theme";

const Card = ({
  label,
  children,
  delay,
}: {
  label: string;
  children: ReactNode;
  delay: number;
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: frame - delay, fps, config: { damping: 18, stiffness: 90 } });
  return (
    <div
      style={{
        flex: 1,
        background: "rgba(24, 22, 32, 0.88)",
        border: "1px solid rgba(255,255,255,0.08)",
        borderRadius: 28,
        padding: "36px 36px 32px",
        opacity: enter,
        transform: `translateY(${(1 - enter) * 28}px)`,
        minHeight: 360,
      }}
    >
      <div
        style={{
          fontFamily,
          fontSize: 15,
          letterSpacing: "0.22em",
          textTransform: "uppercase",
          color: COLORS.cyan,
          fontWeight: 600,
          marginBottom: 22,
        }}
      >
        {label}
      </div>
      {children}
    </div>
  );
};

const UrlRow = ({ text, dim = false }: { text: string; dim?: boolean }) => (
  <div
    style={{
      fontFamily,
      fontSize: 26,
      fontWeight: 500,
      color: dim ? COLORS.muted : COLORS.white,
      background: "rgba(255,255,255,0.04)",
      borderRadius: 14,
      padding: "14px 18px",
      marginBottom: 12,
      border: "1px solid rgba(255,255,255,0.06)",
    }}
  >
    {text}
  </div>
);

export const JobScene = () => {
  const frame = useCurrentFrame();
  const line = interpolate(frame, [40, 70], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ring = interpolate(frame, [150, 230], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const dash = 2 * Math.PI * 54;
  const showBatch = frame >= 70;

  return (
    <AbsoluteFill style={{ padding: "150px 80px 80px" }}>
      <TopBrand />
      <Kicker>{COPY.jobKicker}</Kicker>
      <div
        style={{
          fontFamily,
          fontWeight: 700,
          fontSize: 58,
          letterSpacing: "-0.03em",
          color: COLORS.white,
          maxWidth: 1400,
          lineHeight: 1.05,
          marginBottom: 36,
          opacity: line,
        }}
      >
        {COPY.jobLead}
      </div>
      <div style={{ display: "flex", gap: 28 }}>
        <Card label="One URL" delay={8}>
          <UrlRow text={COPY.sampleUrl} />
          <div style={{ display: "flex", alignItems: "center", gap: 22, marginTop: 28 }}>
            <svg width="128" height="128" viewBox="0 0 128 128">
              <circle cx="64" cy="64" r="54" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" />
              <circle
                cx="64"
                cy="64"
                r="54"
                fill="none"
                stroke={COLORS.magenta}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${dash}`}
                strokeDashoffset={dash * (1 - ring)}
                transform="rotate(-90 64 64)"
              />
              <text
                x="64"
                y="70"
                textAnchor="middle"
                fill={COLORS.white}
                fontFamily={fontFamily}
                fontSize="22"
                fontWeight="700"
              >
                ~1 min
              </text>
            </svg>
            <div style={{ fontFamily, fontSize: 26, lineHeight: 1.35, color: COLORS.body, fontWeight: 500 }}>
              {COPY.jobMinute}
            </div>
          </div>
        </Card>
        <Card label="Batch" delay={18}>
          {COPY.batchUrls.map((url, i) => (
            <UrlRow key={url} text={url} dim={!showBatch && i > 0} />
          ))}
          <div
            style={{
              marginTop: 18,
              fontFamily,
              fontSize: 24,
              lineHeight: 1.4,
              color: COLORS.body,
              fontWeight: 500,
              opacity: showBatch ? 1 : 0.35,
            }}
          >
            {COPY.jobBatch}
          </div>
        </Card>
      </div>
    </AbsoluteFill>
  );
};
