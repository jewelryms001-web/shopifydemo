import { loadFont } from "@remotion/google-fonts/Outfit";

const loaded = loadFont("normal", {
  weights: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const fontFamily = loaded.fontFamily;
