export interface FigmaColor {
  r: number;
  g: number;
  b: number;
}

export interface FigmaFill {
  type: "SOLID" | "GRADIENT_LINEAR";
  color?: FigmaColor;
  opacity?: number;
  gradientStops?: Array<{
    color: FigmaColor & { a: number };
    position: number;
  }>;
  /** Direction: "to-r" | "to-l" | "to-t" | "to-b" | "to-br" | "to-bl" | "to-tr" | "to-tl" */
  gradientDirection?: string;
}

export interface FigmaEffect {
  type: "DROP_SHADOW" | "INNER_SHADOW" | "LAYER_BLUR" | "BACKGROUND_BLUR";
  color?: FigmaColor & { a: number };
  offset?: { x: number; y: number };
  radius: number;
  spread?: number;
  visible: boolean;
}

/** All supported Figma node types the parser can produce. */
export type FigmaNodeType =
  | "FRAME"
  | "TEXT"
  | "RECTANGLE"
  | "ELLIPSE"
  | "LINE"
  | "STAR"
  | "POLYGON"
  | "VECTOR"
  | "COMPONENT"
  | "INSTANCE";

export interface FigmaNodeDescriptor {
  type: FigmaNodeType;
  name: string;
  properties: FigmaProperties;
  children?: FigmaNodeDescriptor[];
}

export interface FigmaProperties {
  // Dimensions
  width?: number;
  height?: number;

  // Layout sizing
  layoutSizingHorizontal?: "FIXED" | "HUG" | "FILL";
  layoutSizingVertical?: "FIXED" | "HUG" | "FILL";

  // Auto-layout
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL";
  primaryAxisAlignItems?: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  counterAxisAlignItems?: "MIN" | "CENTER" | "MAX";
  layoutWrap?: "NO_WRAP" | "WRAP";

  // Padding
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;

  // Spacing
  itemSpacing?: number;
  /** Gap for the cross/counter axis in flex-wrap layouts (Figma counterAxisSpacing). */
  counterAxisSpacing?: number;

  // Fills
  fills?: FigmaFill[];

  // Text fills (inherited by text children)
  textFills?: FigmaFill[];

  // Strokes
  strokes?: FigmaFill[];
  strokeWeight?: number;
  strokeAlign?: "INSIDE" | "OUTSIDE" | "CENTER";

  // Corner radius
  cornerRadius?: number;
  topLeftRadius?: number;
  topRightRadius?: number;
  bottomLeftRadius?: number;
  bottomRightRadius?: number;

  // Opacity
  opacity?: number;

  // Text properties
  characters?: string;
  fontSize?: number;
  fontStyle?: string;
  textAlignHorizontal?: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  textAlignVertical?: "TOP" | "CENTER" | "BOTTOM";

  // Grid simulation
  gridColumns?: number;

  // Clipping
  clipsContent?: boolean;

  // Visibility
  visible?: boolean;

  // Effects (shadows)
  effects?: FigmaEffect[];

  // Absolute positioning
  layoutPositioning?: "ABSOLUTE" | "AUTO";
  x?: number;
  y?: number;

  // Constraint hints for right/bottom edge offsets (used with ABSOLUTE positioning)
  /** Offset from the parent's right edge. Translates to x = parentWidth - nodeWidth - rightOffset */
  rightOffset?: number;
  /** Offset from the parent's bottom edge. Translates to y = parentHeight - nodeHeight - bottomOffset */
  bottomOffset?: number;

  // Percentage-based positioning (from fraction classes like top-1/2, left-1/2)
  /** Horizontal position as percentage of parent width (e.g. 50 for left-1/2). */
  xPercent?: number;
  /** Vertical position as percentage of parent height (e.g. 50 for top-1/2). */
  yPercent?: number;

  // CSS translate offsets (used for centering patterns like -translate-x-1/2)
  /** Horizontal pixel offset from translate-x-[Npx] or translate-x-N. */
  translateX?: number;
  /** Vertical pixel offset from translate-y-[Npx] or translate-y-N. */
  translateY?: number;
  /** Horizontal percentage offset of own width (e.g. -50 for -translate-x-1/2). */
  translateXPercent?: number;
  /** Vertical percentage offset of own height (e.g. -50 for -translate-y-1/2). */
  translateYPercent?: number;

  // Layout child alignment
  layoutAlign?: "STRETCH" | "INHERIT" | "MIN" | "CENTER" | "MAX";
  layoutGrow?: number;

  // Min/Max constraints
  minWidth?: number;
  minHeight?: number;
  maxWidth?: number;
  maxHeight?: number;

  // Text line-height / letter-spacing
  lineHeightPx?: number;
  lineHeightPercent?: number;
  letterSpacing?: number;

  // Text truncation
  textTruncation?: "ENDING";
  maxLines?: number;

  // Typography additions
  textDecoration?: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  textCase?: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE";

  // Grid column span
  gridColumnSpan?: number;

  // Margins (used by parser to wrap in spacer frames)
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;

  // Stroke border side weights
  strokeTopWeight?: number;
  strokeRightWeight?: number;
  strokeBottomWeight?: number;
  strokeLeftWeight?: number;

  // Border additions
  dashPattern?: readonly number[];

  // ---------- Primitive-specific ----------

  // Star / Polygon
  pointCount?: number;
  /** Star inner-to-outer radius ratio (0-1). Only for STAR. */
  innerRadius?: number;

  // Ellipse arc
  arcStartingAngle?: number;
  arcEndingAngle?: number;
  arcInnerRadius?: number;

  // Vector paths (SVG path data)
  vectorPaths?: string;

  // Full SVG markup string for createNodeFromSvg()
  svgString?: string;

  // Component instance
  componentKey?: string;

  // Boolean operation (for future use with BOOLEAN_OPERATION type)
  booleanOperationType?: "UNION" | "INTERSECT" | "SUBTRACT" | "EXCLUDE";

  // ── Aspect ratio ──
  /** Height / width ratio for aspect-[W/H] (e.g. aspect-[4/5] → 1.25). */
  aspectRatio?: number;

  // ── Design-variable binding ──
  /** Figma variable name to bind to this node's fill (e.g. "prefix/primaryColor"). */
  varFill?: string;
  /** Figma variable name to bind to text fill (inherited by text children). */
  varTextFill?: string;
  /** Figma variable name to bind to stroke color. */
  varStroke?: string;

  // ── Parser-internal flags (stripped before Figma node creation) ──
  /** When true, inject layoutAlign:"STRETCH" on auto-layout children (CSS align-items:stretch default). */
  stretchChildren?: boolean;
  /** When true, reverse the children array (flex-col-reverse / flex-row-reverse). */
  reverseChildren?: boolean;
}

/**
 * CSS-inherited text styles that cascade from parent to child elements.
 * Mirrors the CSS inheritance model for text/font properties.
 */
export interface InheritedTextStyles {
  textFills?: FigmaFill[];
  fontSize?: number;
  fontStyle?: string;
  textAlignHorizontal?: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  letterSpacing?: number;
  lineHeightPx?: number;
  lineHeightPercent?: number;
  textDecoration?: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  textCase?: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE";
  /** Inherited variable name for text fill binding. */
  varTextFill?: string;
}
