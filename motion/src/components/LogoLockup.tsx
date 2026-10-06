import { Img, staticFile } from "remotion";
import { fontFamily } from "../fonts";
import { COLORS } from "../theme";

export const LogoMark = ({ size = 96 }: { size?: number }) => {
  return (
    <Img
      src={staticFile("quantanite-logo.png")}
      style={{
        width: size,
        height: size,
        mixBlendMode: "screen",
        objectFit: "contain",
      }}
    />
  );
};

export const LogoLockup = ({
  mark = 84,
  word = 28,
}: {
  mark?: number;
  word?: number;
}) => {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <LogoMark size={mark} />
      <div
        style={{
          fontFamily,
          fontWeight: 600,
          fontSize: word,
          letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: COLORS.white,
        }}
      >
        Quantanite
      </div>
    </div>
  );
};
