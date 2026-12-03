/*
 * ============================================================
 *  Visuals Config — Rope Drop
 * ============================================================
 *  Palette, pastel background themes and juice tuning for the
 *  renderer (assets/js/boardRenderer.js) and object art
 *  (assets/js/objectSprites.js).
 * ============================================================
 */

window.ROPE_VISUALS_CONFIG = {
  /** Rope / object / basket colours. main = body, dark = outline, light = highlight. */
  palette: {
    yellow: { main: "#FFC83D", dark: "#D98F00", light: "#FFE9A3" },
    blue:   { main: "#4DA6FF", dark: "#1F6FD1", light: "#B8DDFF" },
    green:  { main: "#45D07E", dark: "#1E9A52", light: "#B7F2CF" },
    pink:   { main: "#FF76B0", dark: "#D63F83", light: "#FFC7DF" },
    purple: { main: "#A980FF", dark: "#6C45D6", light: "#DCCBFF" },
    orange: { main: "#FF9A45", dark: "#D96412", light: "#FFD2A8" },
  },

  /**
   * Colour sets for ropes and baskets. "classic" uses palette above.
   * Objects are redrawn in the same set so a rope still matches its basket.
   */
  skins: [
    { id: "classic", nameKey: "skinClassic", free: true },
    {
      id: "berry", nameKey: "skinBerry",
      palette: {
        yellow: { main: "#FF4F8B", dark: "#D12668", light: "#FFC2DA" },
        blue:   { main: "#6C63FF", dark: "#3D36C4", light: "#D5D2FF" },
        green:  { main: "#3DDCB0", dark: "#149674", light: "#C8F8E8" },
        pink:   { main: "#FF8FB8", dark: "#E25B8A", light: "#FFD6E6" },
        purple: { main: "#B06BFF", dark: "#7A3AD4", light: "#E4D0FF" },
        orange: { main: "#FF7A4D", dark: "#D94E22", light: "#FFD0BE" },
      },
    },
    {
      id: "ocean", nameKey: "skinOcean",
      palette: {
        yellow: { main: "#3EC6E0", dark: "#1A8EAA", light: "#C9F4FF" },
        blue:   { main: "#2F6BFF", dark: "#1A3FCC", light: "#C9D8FF" },
        green:  { main: "#2FBF9A", dark: "#147A62", light: "#C6F6EA" },
        pink:   { main: "#7AA7FF", dark: "#3D6AD4", light: "#D9E6FF" },
        purple: { main: "#5B4BDB", dark: "#332A8A", light: "#D9D4FF" },
        orange: { main: "#49E0C2", dark: "#1A9A82", light: "#D2FFF4" },
      },
    },
    {
      id: "sunset", nameKey: "skinSunset",
      palette: {
        yellow: { main: "#FFB703", dark: "#D49200", light: "#FFE7A3" },
        blue:   { main: "#FB6F4A", dark: "#D24522", light: "#FFD0C2" },
        green:  { main: "#E85D4C", dark: "#B13228", light: "#FFD0C8" },
        pink:   { main: "#FF8A5B", dark: "#D45A2E", light: "#FFD7C4" },
        purple: { main: "#C2416B", dark: "#8A2348", light: "#F6C9D6" },
        orange: { main: "#F4A261", dark: "#C56A2D", light: "#FFE0C2" },
      },
    },
  ],

  /** Premium sky themes, cycled every 5 levels (levels can override with "theme").
   *  ground/groundDark: translucent shelf + light rim so the floor tints with the theme.
   *  panelBase: solid 3D base drawn under the white pegboard. */
  themes: [
    { top: "#4C8DFF", bottom: "#4A34CC", blobs: ["#6FA4FF", "#5A55F0", "#86B4FF"], panel: "#FFFFFF", peg: "#D2CCF5", panelBase: "#7C6CD0", ground: "rgba(20, 8, 80, 0.32)", groundDark: "rgba(255, 255, 255, 0.4)" },
    { top: "#3FC6FF", bottom: "#3A5BE0", blobs: ["#62D2FF", "#3F86F0", "#80DCFF"], panel: "#FFFFFF", peg: "#C8DDF5", panelBase: "#5F86D8", ground: "rgba(10, 30, 110, 0.3)", groundDark: "rgba(255, 255, 255, 0.4)" },
    { top: "#9A7BFF", bottom: "#4A22B8", blobs: ["#AE94FF", "#6A44D8", "#BCA6FF"], panel: "#FFFFFF", peg: "#DCCEF6", panelBase: "#7A5AD0", ground: "rgba(30, 5, 90, 0.32)", groundDark: "rgba(255, 255, 255, 0.4)" },
    { top: "#6AA8FF", bottom: "#7A3FD0", blobs: ["#86B8FF", "#8A5AE0", "#9CC8FF"], panel: "#FFFFFF", peg: "#D8D0F5", panelBase: "#8466D0", ground: "rgba(40, 10, 100, 0.3)", groundDark: "rgba(255, 255, 255, 0.4)" },
    { top: "#4A3AB8", bottom: "#1E1060", blobs: ["#5A4AC8", "#2E1E88", "#6A5AD8"], panel: "#FFFFFF", peg: "#CCC6EA", panelBase: "#5A4AA8", ground: "rgba(5, 0, 40, 0.36)", groundDark: "rgba(255, 255, 255, 0.3)" },
  ],

  /** The game screen paints an animated chapter sky behind the canvas (index.html #gameBg). */
  transparentSky: true,

  maxDevicePixelRatio: 2.5,

  /** Camera shake (world units) per unit of impact speed, and its cap. */
  shakePerSpeed: 0.0022,
  shakeMax: 7,
  shakeDecay: 11,

  /** Idle rope sway amplitude (world units) and speed. */
  swayAmp: 2.2,
  swaySpeed: 1.6,

  /** Hanging object follow spring (pendulum feel while dragging). */
  swingStiffness: 90,
  swingDamping: 9,

  /** Squash & stretch springs. */
  squashStiffness: 260,
  squashDamping: 14,
  stretchPerSpeed: 0.00005,
  stretchMax: 0.16,

  /** Basket glow when its object approaches during DROP. */
  approachDistance: 320,
};
