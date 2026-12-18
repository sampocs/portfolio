export const colors = {
  background: "#000000",
  foreground: "#F5F5F5",
  muted: "#999999",
  card: "#242424",
  accent: "#242424",
  border: "#333333",
  destructive: "#FF3249",
  destructiveBackground: "#48070F",
  success: "#34D86C",
  successBackground: "#00351D",
  allocationTarget: "#61E3FA",
  allocationUnderTarget: "#FF5C6F",
  chip: "#1C1C1E",
  allocationTargetBar: "#8E8E93", // Neutral, so colour on the Assets bars only marks over or under target
  raised: "#161618",
  hairline: "#2A2A2C",
  tabBar: "rgba(18, 18, 20, 0.96)",
};

export const typography = {
  fontFamily: "System", // Uses SF Pro on iOS, Roboto on Android - clean modern system fonts
  sizes: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 18,
    xl: 20,
    xxl: 24,
    xxxl: 32,
  },
  weights: {
    normal: "400" as const,
    medium: "500" as const,
    semibold: "600" as const,
    bold: "700" as const,
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const borderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
};

export const theme = {
  colors,
  typography,
  spacing,
  borderRadius,
};
