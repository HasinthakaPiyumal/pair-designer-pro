import {
  parse,
  HTMLElement,
  TextNode,
  Node as HtmlNode,
  NodeType,
} from "node-html-parser";
import {
  FigmaNodeDescriptor,
  FigmaNodeType,
  FigmaProperties,
  InheritedTextStyles,
} from "./types.js";
import {
  mapTailwindClasses,
  buildInheritedStyles,
  applyInheritedStyles,
} from "./tailwindMapper.js";

/**
 * Decode common HTML entities to their Unicode equivalents.
 * Handles named entities, decimal (&#NNN;), and hex (&#xHHH;) forms.
 */
function decodeHtmlEntities(text: string): string {
  const ENTITY_MAP: Record<string, string> = {
    "&amp;": "&",
    "&lt;": "<",
    "&gt;": ">",
    "&quot;": '"',
    "&#39;": "'",
    "&apos;": "'",
    "&nbsp;": "\u00A0",
    "&rarr;": "\u2192",
    "&larr;": "\u2190",
    "&uarr;": "\u2191",
    "&darr;": "\u2193",
    "&harr;": "\u2194",
    "&mdash;": "\u2014",
    "&ndash;": "\u2013",
    "&lsquo;": "\u2018",
    "&rsquo;": "\u2019",
    "&ldquo;": "\u201C",
    "&rdquo;": "\u201D",
    "&bull;": "\u2022",
    "&hellip;": "\u2026",
    "&copy;": "\u00A9",
    "&reg;": "\u00AE",
    "&trade;": "\u2122",
    "&deg;": "\u00B0",
    "&times;": "\u00D7",
    "&divide;": "\u00F7",
    "&plusmn;": "\u00B1",
    "&laquo;": "\u00AB",
    "&raquo;": "\u00BB",
    "&cent;": "\u00A2",
    "&pound;": "\u00A3",
    "&yen;": "\u00A5",
    "&euro;": "\u20AC",
    "&sect;": "\u00A7",
    "&para;": "\u00B6",
    "&middot;": "\u00B7",
    "&frac12;": "\u00BD",
    "&frac14;": "\u00BC",
    "&frac34;": "\u00BE",
    "&iquest;": "\u00BF",
    "&iexcl;": "\u00A1",
    "&check;": "\u2713",
    "&cross;": "\u2717",
    "&star;": "\u2605",
    "&hearts;": "\u2665",
    "&diams;": "\u2666",
    "&clubs;": "\u2663",
    "&spades;": "\u2660",
  };

  return text
    .replace(/&[a-zA-Z]+;/g, (match) => ENTITY_MAP[match] ?? match)
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

/** Supported HTML tags for the current engine. */
const SUPPORTED_TAGS = new Set([
  "div",
  "br",
  "span",
  "section",
  "header",
  "footer",
  "main",
  "nav",
  "aside",
  "article",
  "ul",
  "ol",
  "li",
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "button",
  "a",
  "img",
  "label",
  "input",
  "hr",
  "svg",
]);

/**
 * Map from `data-type` attribute values to Figma node types.
 * Lowercase keys for case-insensitive matching.
 */
const DATA_TYPE_MAP: Record<string, FigmaNodeType> = {
  rect: "RECTANGLE",
  rectangle: "RECTANGLE",
  ellipse: "ELLIPSE",
  circle: "ELLIPSE",
  line: "LINE",
  star: "STAR",
  polygon: "POLYGON",
  vector: "VECTOR",
  component: "COMPONENT",
  instance: "INSTANCE",
};

/** Tags that auto-map to specific Figma primitive types. */
const TAG_TYPE_MAP: Record<string, FigmaNodeType> = {
  svg: "VECTOR",
};

/** Tags that have special default sizing when rendering as frames. */
const HR_DEFAULT_HEIGHT = 1;

/** Tags that map to text nodes instead of frames when they contain only text. */
const TEXT_TAGS = new Set([
  "p",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "span",
  "label",
  "a",
]);

/** Inline tags that can safely be flattened into a TEXT node. */
const INLINE_TEXT_TAGS = new Set(["span", "a", "label", "br"]);

/**
 * Tags that should always be FRAME-like containers even when they contain only text.
 * Buttons need backgrounds, padding, borders etc. that TEXT nodes can't represent.
 */
const ALWAYS_FRAME_TAGS = new Set(["button"]);

/** Default font sizes for heading tags. */
const HEADING_SIZES: Record<string, number> = {
  h1: 36,
  h2: 30,
  h3: 24,
  h4: 20,
  h5: 18,
  h6: 16,
};

/**
 * Parse an HTML/Tailwind string into a Figma-compatible node tree.
 * Current engine supports: <div>, text nodes, and basic Tailwind classes.
 */
export function parseHtmlToFigmaTree(html: string): FigmaNodeDescriptor {
  const root = parse(html.trim(), {
    lowerCaseTagName: true,
    comment: false,
  });

  // Gather top-level element children (skip pure whitespace text)
  const topElements = root.childNodes.filter((n) => {
    if (n.nodeType === NodeType.ELEMENT_NODE) return true;
    if (n.nodeType === NodeType.TEXT_NODE) {
      return (n as TextNode).rawText.trim().length > 0;
    }
    return false;
  });

  if (topElements.length === 0) {
    throw new Error("No valid HTML elements found in the provided code.");
  }

  // If there's a single root element, convert it directly
  if (
    topElements.length === 1 &&
    topElements[0].nodeType === NodeType.ELEMENT_NODE
  ) {
    const tree = convertElement(topElements[0] as HTMLElement, {});
    finalizeSizing(tree);
    return tree;
  }

  // Multiple top-level elements → wrap in a root frame
  const children = topElements.map((el) => {
    if (el.nodeType === NodeType.ELEMENT_NODE) {
      return convertElement(el as HTMLElement, {});
    }
    // Text node
    const text = decodeHtmlEntities((el as TextNode).rawText.trim());
    return createTextDescriptor(text, {});
  });

  const wrapper: FigmaNodeDescriptor = {
    type: "FRAME",
    name: "root",
    properties: {
      layoutMode: "VERTICAL",
      layoutSizingHorizontal: "HUG",
      layoutSizingVertical: "HUG",
    },
    children,
  };
  finalizeSizing(wrapper);
  return wrapper;
}

/**
 * Recursively convert an HTMLElement to a FigmaNodeDescriptor.
 */
function convertElement(
  el: HTMLElement,
  inherited: InheritedTextStyles,
): FigmaNodeDescriptor {
  const tag = el.tagName?.toLowerCase() ?? "div";

  // Explicit line break element (used inside text blocks).
  // Render as a zero-height spacer so it doesn't create unintended large gaps.
  if (tag === "br") {
    return {
      type: "FRAME",
      name: resolveNodeName(el, "br"),
      properties: {
        width: 0,
        height: 0,
        layoutSizingHorizontal: "FIXED",
        layoutSizingVertical: "FIXED",
      },
      children: [],
    };
  }

  // Warn-skip unsupported tags gracefully (treat as div)
  if (!SUPPORTED_TAGS.has(tag)) {
    // Treat unsupported tags as divs
  }

  // Parse Tailwind classes
  const classAttr = el.getAttribute("class") ?? "";
  const classes = classAttr.split(/\s+/).filter((c) => c.length > 0);
  const props = mapTailwindClasses(classes);

  // Apply heading default font sizes (before inheritance merge so they act as element defaults)
  if (HEADING_SIZES[tag] && !props.fontSize) {
    props.fontSize = HEADING_SIZES[tag];
    if (!props.fontStyle) {
      props.fontStyle = "Bold";
    }
  }

  // Merge inherited text styles into this element's properties.
  // "merged" contains the effective property set: local values win, then inherited.
  const mergedProps = applyInheritedStyles(inherited, props);

  // Build the inherited styles that will cascade to children.
  // This uses the merged (resolved) values so children see the full chain.
  const childInherited = buildInheritedStyles(inherited, mergedProps);

  // ── Resolve Figma node type ──────────────────────────────────────
  const dataType = el.getAttribute("data-type")?.toLowerCase();
  const resolvedType: FigmaNodeType =
    (dataType && DATA_TYPE_MAP[dataType]) || TAG_TYPE_MAP[tag] || "FRAME";

  // ── Read primitive-specific data attributes ──────────────────────
  readPrimitiveAttrs(el, mergedProps, resolvedType);

  // Determine child nodes
  const childNodes = el.childNodes.filter((n) => {
    if (n.nodeType === NodeType.ELEMENT_NODE) return true;
    if (n.nodeType === NodeType.TEXT_NODE) {
      return (n as TextNode).rawText.trim().length > 0;
    }
    return false;
  });

  // ── Leaf primitives (no children expected) ───────────────────────
  const LEAF_TYPES = new Set<FigmaNodeType>([
    "RECTANGLE",
    "ELLIPSE",
    "LINE",
    "STAR",
    "POLYGON",
    "VECTOR",
    "INSTANCE",
  ]);
  if (LEAF_TYPES.has(resolvedType)) {
    // For <svg> elements, read HTML width/height attributes if Tailwind classes
    // didn't set them, and serialize the full SVG markup for client-side rendering.
    if (tag === "svg") {
      const svgW = el.getAttribute("width");
      const svgH = el.getAttribute("height");
      if (svgW && mergedProps.width === undefined) {
        mergedProps.width = parseFloat(svgW) || 24;
      }
      if (svgH && mergedProps.height === undefined) {
        mergedProps.height = parseFloat(svgH) || 24;
      }
      // Serialize the full SVG element so the client can render it with
      // figma.createNodeFromSvg() for accurate vector rendering.
      let svgMarkup = el.outerHTML;

      // Resolve "currentColor" references in stroke/fill attributes.
      // In CSS, currentColor inherits the text color from the parent.
      // Figma's createNodeFromSvg() doesn't understand currentColor,
      // so we replace it with the actual inherited color.
      const textFills = mergedProps.textFills ?? inherited.textFills;
      if (textFills && textFills.length > 0 && textFills[0].color) {
        const c = textFills[0].color;
        const hex =
          "#" +
          Math.round(c.r * 255)
            .toString(16)
            .padStart(2, "0") +
          Math.round(c.g * 255)
            .toString(16)
            .padStart(2, "0") +
          Math.round(c.b * 255)
            .toString(16)
            .padStart(2, "0");
        svgMarkup = svgMarkup.replace(/currentColor/gi, hex);
      } else {
        // No inherited text color — default to white if parent has no fills
        // or black as a safe fallback
        svgMarkup = svgMarkup.replace(/currentColor/gi, "#000000");
      }

      mergedProps.svgString = svgMarkup;
    }
    return {
      type: resolvedType,
      name: resolveNodeName(el, dataType ?? tag),
      properties: {
        ...mergedProps,
        width: mergedProps.width ?? 100,
        height: mergedProps.height ?? (resolvedType === "LINE" ? 0 : 100),
      },
    };
  }

  // ── COMPONENT type wraps children like a frame ───────────────────
  if (resolvedType === "COMPONENT") {
    return buildFrameLikeDescriptor(
      el,
      tag,
      mergedProps,
      childNodes,
      childInherited,
      "COMPONENT",
    );
  }

  // If a text-oriented tag contains text/inline content, flatten into one TEXT node.
  // This preserves line breaks (<br/>) and avoids rendering inline tags as frame rows.
  // Buttons are excluded — they need frame styling (bg, padding, radius, shadow).
  if (
    TEXT_TAGS.has(tag) &&
    !ALWAYS_FRAME_TAGS.has(tag) &&
    childNodes.length > 0
  ) {
    const textContent = flattenTextContent(childNodes);
    if (textContent !== null && textContent.length > 0) {
      return createTextDescriptor(
        textContent,
        mergedProps,
        resolveNodeName(el, tag),
      );
    }
  }

  // If element has no children and no text, create empty frame
  if (childNodes.length === 0) {
    const directText = el.text?.trim();
    if (directText && directText.length > 0) {
      return createTextDescriptor(
        directText,
        mergedProps,
        resolveNodeName(el, tag),
      );
    }

    // Detect 1px-thin elements (h-px / h-[1px] or w-px / w-[1px]) with no children → LINE
    // A horizontal line: height === 1 (h-px). A vertical line: width === 1 (w-px).
    const isHorizontalLine =
      mergedProps.height === 1 && mergedProps.width !== 1;
    const isVerticalLine = mergedProps.width === 1 && mergedProps.height !== 1;
    if (isHorizontalLine || isVerticalLine) {
      // Move bg fill → stroke so Figma renders the line color correctly
      const lineStrokes =
        mergedProps.fills && mergedProps.fills.length > 0
          ? mergedProps.fills
          : mergedProps.strokes && mergedProps.strokes.length > 0
            ? mergedProps.strokes
            : [{ type: "SOLID" as const, color: { r: 0.2, g: 0.22, b: 0.27 } }];
      const {
        fills: _f,
        strokes: _s,
        height: _h,
        width: _w,
        ...lineBaseProps
      } = mergedProps;
      return {
        type: "LINE",
        name: resolveNodeName(el, tag),
        properties: {
          ...lineBaseProps,
          // For horizontal lines, length is the width; for vertical, the height
          ...(isHorizontalLine
            ? {
                width: _w ?? 100,
                layoutSizingHorizontal:
                  lineBaseProps.layoutSizingHorizontal ?? "FILL",
              }
            : {
                height: _h ?? 100,
                layoutSizingVertical:
                  lineBaseProps.layoutSizingVertical ?? "FILL",
              }),
          strokeWeight: 1,
          strokes: lineStrokes,
          fills: [],
        },
      };
    }

    // Empty frame (e.g., spacer, image placeholder)
    const isHr = tag === "hr";
    const defaultHeight = isHr ? HR_DEFAULT_HEIGHT : 100;

    if (isHr && (!mergedProps.fills || mergedProps.fills.length === 0)) {
      if (mergedProps.strokes && mergedProps.strokes.length > 0) {
        mergedProps.fills = [...mergedProps.strokes];
      } else {
        mergedProps.fills = [
          { type: "SOLID", color: { r: 0.2, g: 0.22, b: 0.27 } },
        ];
      }
    }

    return {
      type: "FRAME",
      name: resolveNodeName(el, tag),
      properties: {
        ...mergedProps,
        width: mergedProps.width ?? 100,
        height: mergedProps.height ?? defaultHeight,
      },
      children: [],
    };
  }

  // Mixed content: element children and/or text → FRAME
  return buildFrameLikeDescriptor(
    el,
    tag,
    mergedProps,
    childNodes,
    childInherited,
    "FRAME",
  );
}

/**
 * Resolve the Figma node name from an HTML element.
 * Priority: name attribute → id attribute → data-name attribute → tag name.
 */
function resolveNodeName(el: HTMLElement, fallback: string): string {
  return (
    el.getAttribute("name") ??
    el.getAttribute("id") ??
    el.getAttribute("data-name") ??
    fallback
  );
}

/**
 * Read primitive-specific `data-*` attributes and merge them into properties.
 */
function readPrimitiveAttrs(
  el: HTMLElement,
  props: FigmaProperties,
  type: FigmaNodeType,
): void {
  // Star / Polygon point count
  const pointCount = el.getAttribute("data-points");
  if (pointCount) props.pointCount = parseInt(pointCount, 10) || 5;

  // Star inner radius ratio
  const innerRadius = el.getAttribute("data-inner-radius");
  if (innerRadius) props.innerRadius = parseFloat(innerRadius) || 0.38;

  // Ellipse arc
  const arcStart = el.getAttribute("data-arc-start");
  if (arcStart) props.arcStartingAngle = parseFloat(arcStart);
  const arcEnd = el.getAttribute("data-arc-end");
  if (arcEnd) props.arcEndingAngle = parseFloat(arcEnd);
  const arcInner = el.getAttribute("data-arc-inner-radius");
  if (arcInner) props.arcInnerRadius = parseFloat(arcInner);

  // SVG vector path
  const vectorPath = el.getAttribute("data-path");
  if (vectorPath) props.vectorPaths = vectorPath;

  // Component instance key
  const compKey = el.getAttribute("data-component-key");
  if (compKey) props.componentKey = compKey;

  // Stroke weight (useful for LINE, VECTOR, or any shape)
  const sw = el.getAttribute("data-stroke-weight");
  if (sw) props.strokeWeight = parseFloat(sw) || 1;

  // Design-variable bindings
  const varFill = el.getAttribute("data-var-fill");
  if (varFill) props.varFill = varFill;
  const varText = el.getAttribute("data-var-text");
  if (varText) props.varTextFill = varText;
  const varStroke = el.getAttribute("data-var-stroke");
  if (varStroke) props.varStroke = varStroke;

  // Stroke align
  const sa = el.getAttribute("data-stroke-align");
  if (sa && ["INSIDE", "OUTSIDE", "CENTER"].includes(sa.toUpperCase())) {
    props.strokeAlign = sa.toUpperCase() as "INSIDE" | "OUTSIDE" | "CENTER";
  }

  // Default point count for stars / polygons if not provided
  if (type === "STAR" && !props.pointCount) props.pointCount = 5;
  if (type === "POLYGON" && !props.pointCount) props.pointCount = 3;
}

/**
 * Build a FRAME-like or COMPONENT descriptor with children.
 */
function buildFrameLikeDescriptor(
  el: HTMLElement,
  tag: string,
  mergedProps: FigmaProperties,
  childNodes: HtmlNode[],
  childInherited: InheritedTextStyles,
  nodeType: "FRAME" | "COMPONENT",
): FigmaNodeDescriptor {
  const children: FigmaNodeDescriptor[] = [];

  for (const child of childNodes) {
    if (child.nodeType === NodeType.ELEMENT_NODE) {
      const childDesc = convertElement(child as HTMLElement, childInherited);
      children.push(wrapWithMarginIfNeeded(childDesc));
    } else if (child.nodeType === NodeType.TEXT_NODE) {
      // Collapse internal whitespace runs to a single space.
      const raw = decodeHtmlEntities((child as TextNode).rawText);
      const collapsed = raw.replace(/\s+/g, " ");
      const hasElementSiblings = childNodes.some(
        (n) => n !== child && n.nodeType === NodeType.ELEMENT_NODE,
      );
      // Trim fully unless inline context (sibling elements exist).
      const trimmed = hasElementSiblings
        ? collapsed.replace(/^\s+/, "")
        : collapsed.trim();
      // Detect trailing space (before trimming) — we'll add a spacer for it.
      const hasTrailingSpace = hasElementSiblings && /\s$/.test(collapsed);
      // Always store the fully-trimmed text in the node itself.
      const text = trimmed.trimEnd();
      if (text.length > 0) {
        // Build props for bare text nodes from inherited styles
        const textProps: FigmaProperties = {
          textFills: childInherited.textFills,
          fontSize: childInherited.fontSize,
          fontStyle: childInherited.fontStyle,
          // Buttons default to center-aligned text unless the class overrides it
          textAlignHorizontal:
            childInherited.textAlignHorizontal ??
            (ALWAYS_FRAME_TAGS.has(tag) ? "CENTER" : undefined),
          letterSpacing: childInherited.letterSpacing,
          lineHeightPx: childInherited.lineHeightPx,
          lineHeightPercent: childInherited.lineHeightPercent,
          textDecoration: childInherited.textDecoration,
          textCase: childInherited.textCase,
          varTextFill: childInherited.varTextFill,
        };
        children.push(createTextDescriptor(text, textProps));

        // Figma auto-layout ignores trailing whitespace in text nodes.
        // Insert a transparent spacer whose width ≈ one space character
        // (roughly 0.25× the font size) so adjacent elements have proper spacing.
        if (hasTrailingSpace) {
          const fontSize = (childInherited.fontSize as number) ?? 16;
          const spaceWidth = Math.round(fontSize * 0.25);
          children.push({
            type: "FRAME",
            name: "space",
            properties: {
              width: spaceWidth,
              height: fontSize,
              layoutSizingHorizontal: "FIXED",
              layoutSizingVertical: "FIXED",
              fills: [],
            },
            children: [],
          });
        }
      }
    }
  }

  // Strip margin props and parser-internal flags from the node itself
  const {
    marginTop: _mt,
    marginRight: _mr,
    marginBottom: _mb,
    marginLeft: _ml,
    stretchChildren: _sc,
    reverseChildren: _rc,
    ...propsWithoutMargin
  } = mergedProps;

  // For text-oriented tags that become frames (mixed inline content),
  // default to HORIZONTAL layout (text flows left-to-right) unless
  // <br/> elements are present, which indicate line breaks.
  let defaultLayoutMode: "VERTICAL" | "HORIZONTAL" | "NONE" =
    children.length > 0 ? "VERTICAL" : "NONE";
  if (
    TEXT_TAGS.has(tag) &&
    !ALWAYS_FRAME_TAGS.has(tag) &&
    children.length > 0
  ) {
    const hasBr = childNodes.some(
      (n) =>
        n.nodeType === NodeType.ELEMENT_NODE &&
        (n as HTMLElement).tagName?.toLowerCase() === "br",
    );
    defaultLayoutMode = hasBr ? "VERTICAL" : "HORIZONTAL";
  }

  // CSS align-items: stretch is the default for flex containers AND block containers.
  // In CSS, block children fill their parent's width by default.
  // Inject layoutAlign="STRETCH" on each child that has no explicit self-alignment,
  // so children fill the container's cross axis (e.g. full width inside flex-col).
  // _sc === true  → explicit flex stretch (e.g. flex/flex-col default, or items-stretch)
  // _sc === undefined → no flex class at all → CSS block default → stretch horizontally
  // _sc === false → explicit non-stretch (items-center, items-start, items-end)
  const effectiveLayoutMode =
    propsWithoutMargin.layoutMode ?? defaultLayoutMode;
  if (_sc !== false && effectiveLayoutMode !== "NONE") {
    for (const child of children) {
      // Absolute-positioned children are outside the normal layout flow.
      // They should NOT receive stretch alignment.
      if (child.properties.layoutPositioning === "ABSOLUTE") continue;

      if (!child.properties.layoutAlign) {
        // Don't stretch children that already have explicit fixed sizing on the cross axis.
        // flex-col (VERTICAL layout): cross axis = horizontal → skip if child has fixed width
        // flex-row (HORIZONTAL layout): cross axis = vertical → skip if child has fixed height
        const crossAxisFixed =
          effectiveLayoutMode === "VERTICAL"
            ? child.properties.layoutSizingHorizontal === "FIXED" ||
              child.properties.layoutSizingHorizontal === "HUG" ||
              (child.properties.layoutSizingHorizontal === undefined &&
                child.properties.width !== undefined)
            : child.properties.layoutSizingVertical === "FIXED" ||
              child.properties.layoutSizingVertical === "HUG" ||
              (child.properties.layoutSizingVertical === undefined &&
                child.properties.height !== undefined);
        if (!crossAxisFixed) {
          child.properties.layoutAlign = "STRETCH";
          // Figma requires the cross-axis sizing to be FILL for stretch to work.
          // flex-col → fill horizontal; flex-row → fill vertical.
          if (effectiveLayoutMode === "VERTICAL") {
            child.properties.layoutSizingHorizontal = "FILL";
          } else {
            child.properties.layoutSizingVertical = "FILL";
          }
        }
      }
    }
  }

  // TEXT nodes in vertical layouts must fill the parent width so that text
  // wraps instead of expanding infinitely (CSS text wraps by default;
  // Figma's textAutoResize="WIDTH_AND_HEIGHT" does not).
  //
  // IMPORTANT: Only apply when this container has a bounded width (explicit
  // width, FILL sizing, or maxWidth). In Figma, FILL children inside HUG
  // parents cause circular sizing — the child fills the parent while the
  // parent hugs the child, collapsing both to minimum width.
  // In a HUG container, TEXT nodes should keep WIDTH_AND_HEIGHT auto-resize
  // so they expand to their natural width and the parent hugs them.
  const parentHasBoundedWidth =
    propsWithoutMargin.width !== undefined ||
    propsWithoutMargin.layoutSizingHorizontal === "FILL" ||
    propsWithoutMargin.maxWidth !== undefined;

  if (effectiveLayoutMode === "VERTICAL" && parentHasBoundedWidth) {
    // When the parent uses a non-stretch cross-axis alignment (items-center,
    // items-end) and we set FILL on TEXT children for wrapping, the FILL sizing
    // makes counterAxisAlignItems irrelevant (FILL children span the full width).
    // Propagate the parent's cross-axis alignment as textAlignHorizontal on
    // TEXT children so the text is visually centered / right-aligned to match
    // the CSS `items-center` / `items-end` behaviour.
    const crossAlign = propsWithoutMargin.counterAxisAlignItems;
    const textAlignFromCross: "CENTER" | "RIGHT" | undefined =
      crossAlign === "CENTER"
        ? "CENTER"
        : crossAlign === "MAX"
          ? "RIGHT"
          : undefined;

    for (const child of children) {
      if (
        child.type === "TEXT" &&
        child.properties.layoutSizingHorizontal === undefined
      ) {
        child.properties.layoutSizingHorizontal = "FILL";
        // Apply text alignment from parent's cross-axis alignment if the
        // child doesn't already have explicit text alignment.
        if (textAlignFromCross && !child.properties.textAlignHorizontal) {
          child.properties.textAlignHorizontal = textAlignFromCross;
        }
      }
      // Also handle TEXT nodes wrapped in margin frames (e.g. mb-8 on a <p> tag).
      // wrapWithMarginIfNeeded wraps TEXT nodes in a FRAME with name ending "-margin",
      // so the TEXT FILL logic above misses them. Reach into the wrapper and set FILL
      // on both the wrapper and the inner TEXT so text wraps at the container width.
      if (
        child.type === "FRAME" &&
        child.name.endsWith("-margin") &&
        child.children &&
        child.children.length === 1
      ) {
        const inner = child.children[0];
        if (
          inner.type === "TEXT" &&
          inner.properties.layoutSizingHorizontal === undefined
        ) {
          inner.properties.layoutSizingHorizontal = "FILL";
          if (textAlignFromCross && !inner.properties.textAlignHorizontal) {
            inner.properties.textAlignHorizontal = textAlignFromCross;
          }
          // The wrapper must also FILL so the inner TEXT has a width to fill against
          if (
            child.properties.layoutSizingHorizontal === undefined ||
            child.properties.layoutSizingHorizontal === "HUG"
          ) {
            child.properties.layoutSizingHorizontal = "FILL";
          }
        }
      }
    }
  }

  // flex-col-reverse / flex-row-reverse: reverse the child order
  if (_rc) {
    children.reverse();
  }

  // Buttons default to centered children on both axes unless classes override
  const isButtonTag = ALWAYS_FRAME_TAGS.has(tag);

  // CSS text-align (text-center, text-right, text-left) on a container centers
  // inline/text content. In Figma this must be expressed as axis alignment on the frame
  // in addition to textAlignHorizontal on text children.
  const textAlign = propsWithoutMargin.textAlignHorizontal;
  const textAlignToAxis =
    textAlign === "CENTER"
      ? "CENTER"
      : textAlign === "RIGHT"
        ? "MAX"
        : textAlign === "LEFT"
          ? "MIN"
          : undefined;

  const finalLayoutMode = propsWithoutMargin.layoutMode ?? defaultLayoutMode;

  // Text-oriented tags (h1-h6, p, span, etc.) that contain styled inline children
  // become HORIZONTAL frames. In CSS, inline text wraps at the container boundary.
  // In Figma, we replicate this by enabling WRAP on the auto-layout frame so child
  // text nodes that exceed the parent width wrap to the next line.
  const isTextOrientedHorizontal =
    TEXT_TAGS.has(tag) &&
    !ALWAYS_FRAME_TAGS.has(tag) &&
    finalLayoutMode === "HORIZONTAL";
  const layoutWrap =
    propsWithoutMargin.layoutWrap ??
    (isTextOrientedHorizontal ? "WRAP" : undefined);

  // For text-align mapping:
  // HORIZONTAL layout → text-center maps to primaryAxisAlignItems (horizontal axis is primary)
  // VERTICAL layout → text-center maps to counterAxisAlignItems (horizontal axis is counter)
  const textAlignPrimary =
    finalLayoutMode === "HORIZONTAL" ? textAlignToAxis : undefined;
  const textAlignCounter =
    finalLayoutMode === "VERTICAL" ? textAlignToAxis : undefined;

  // ── Absolute children: use Figma native layoutPositioning ──────
  // Figma auto-layout frames natively support `layoutPositioning: "ABSOLUTE"`
  // on children. Absolute children are removed from the auto-layout flow and
  // float over the auto-layout content. The client sets Figma `constraints`
  // based on the offset directions (top/left → MIN, right → MAX, bottom → MAX)
  // so that when the parent resizes (e.g. FILL sizing), absolute children
  // reposition correctly.

  // CSS default is overflow:visible → Figma equivalent is clipsContent=false.
  // Only clip when the user explicitly asked for overflow-hidden / overflow-clip.
  const clipsContent = propsWithoutMargin.clipsContent ?? false;

  // Figma quirk: SPACE_BETWEEN + FILL children + itemSpacing doesn't produce
  // visible gaps — FILL children consume all space and SPACE_BETWEEN distributes
  // zero remaining space, ignoring itemSpacing. When every layout-participating
  // child is FILL on the primary axis, SPACE_BETWEEN is redundant (items already
  // span the full width). Downgrade to MIN so itemSpacing (gap) is honoured.
  let resolvedPrimaryAlign = propsWithoutMargin.primaryAxisAlignItems;
  if (
    resolvedPrimaryAlign === "SPACE_BETWEEN" &&
    propsWithoutMargin.itemSpacing !== undefined &&
    (propsWithoutMargin.itemSpacing as number) > 0 &&
    children.length > 0
  ) {
    const primaryFillKey =
      finalLayoutMode === "VERTICAL"
        ? "layoutSizingVertical"
        : "layoutSizingHorizontal";
    const allFill = children.every(
      (c) =>
        c.properties.layoutPositioning === "ABSOLUTE" ||
        c.properties[primaryFillKey] === "FILL" ||
        // flex-1 / flex-grow: layoutGrow > 0 means the child will become FILL
        // on the primary axis (set by the client), so treat it as FILL here.
        (c.properties.layoutGrow as number) > 0,
    );
    if (allFill) {
      resolvedPrimaryAlign = "MIN";
    }
  }

  // Return the frame directly — absolute children keep their layoutPositioning
  return {
    type: nodeType,
    name: resolveNodeName(el, tag),
    properties: {
      ...propsWithoutMargin,
      clipsContent,
      layoutMode: finalLayoutMode,
      ...(layoutWrap ? { layoutWrap } : {}),
      primaryAxisAlignItems:
        resolvedPrimaryAlign ?? (isButtonTag ? "CENTER" : textAlignPrimary),
      counterAxisAlignItems:
        propsWithoutMargin.counterAxisAlignItems ??
        (isButtonTag ? "CENTER" : textAlignCounter),
      layoutSizingHorizontal:
        propsWithoutMargin.layoutSizingHorizontal ??
        (propsWithoutMargin.width !== undefined ? "FIXED" : undefined),
      layoutSizingVertical:
        propsWithoutMargin.layoutSizingVertical ??
        (propsWithoutMargin.height !== undefined ? "FIXED" : undefined),
    },
    children,
  };
}

/**
 * Recursively walk the node tree and default any undefined layoutSizing to "HUG".
 * This must run AFTER parent stretch logic has had a chance to override children's sizing.
 * Without this, children built by buildFrameLikeDescriptor leave sizing undefined
 * so that the parent's stretch logic can detect "no explicit sizing" vs "HUG from w-fit".
 */
function finalizeSizing(node: FigmaNodeDescriptor): void {
  if (node.type === "FRAME" || node.type === "COMPONENT") {
    if (node.properties.layoutSizingHorizontal === undefined) {
      node.properties.layoutSizingHorizontal =
        node.properties.width !== undefined ? "FIXED" : "HUG";
    }
    if (node.properties.layoutSizingVertical === undefined) {
      node.properties.layoutSizingVertical =
        node.properties.height !== undefined ? "FIXED" : "HUG";
    }
  }
  if (node.children) {
    for (const child of node.children) {
      finalizeSizing(child);
    }
  }
}

/**
 * If a descriptor has margin properties, wrap it in a transparent spacer frame
 * that uses padding to simulate the margin. Otherwise return as-is.
 *
 * For TEXT-type nodes the wrapper is an autolayout FRAME; any explicit
 * width / height on the text node is moved to the wrapper so the text fills it.
 */
function wrapWithMarginIfNeeded(
  desc: FigmaNodeDescriptor,
): FigmaNodeDescriptor {
  const { marginTop, marginRight, marginBottom, marginLeft, ...rest } =
    desc.properties;

  // For absolute-positioned elements, fold margins into x/y position offsets.
  // This handles CSS centering patterns like `absolute top-1/2 left-1/2 -ml-[50%] -mt-[50%]`.
  if (rest.layoutPositioning === "ABSOLUTE") {
    if (marginLeft) rest.x = (rest.x ?? 0) + marginLeft;
    if (marginTop) rest.y = (rest.y ?? 0) + marginTop;
    if (marginRight) rest.rightOffset = (rest.rightOffset ?? 0) - marginRight;
    if (marginBottom)
      rest.bottomOffset = (rest.bottomOffset ?? 0) - marginBottom;
    return { ...desc, properties: rest };
  }

  const hasMargin =
    (marginTop && marginTop > 0) ||
    (marginRight && marginRight > 0) ||
    (marginBottom && marginBottom > 0) ||
    (marginLeft && marginLeft > 0);

  // TEXT nodes also need wrapping when they carry frame-only constraints
  // (maxWidth, minWidth, etc.) that Figma TEXT nodes don't support.
  const hasFrameConstraints =
    desc.type === "TEXT" &&
    (rest.maxWidth !== undefined ||
      rest.minWidth !== undefined ||
      rest.maxHeight !== undefined ||
      rest.minHeight !== undefined);

  if (!hasMargin && !hasFrameConstraints) return desc;

  // ── TEXT nodes: wrap in an autolayout FRAME ─────────────────────────────
  // Figma TEXT nodes don't participate in auto-layout padding, so we move the
  // text into a wrapper FRAME. Any explicit width / height travels to the
  // wrapper; the text node itself switches to FILL so it fills the wrapper.
  if (desc.type === "TEXT") {
    const {
      width,
      height,
      layoutSizingHorizontal,
      layoutSizingVertical,
      // These are frame-level constraints — strip from TEXT, put on wrapper
      maxWidth,
      minWidth,
      maxHeight,
      minHeight,
      ...textRest
    } = rest;

    const hasFixedWidth = width !== undefined;
    const hasFixedHeight = height !== undefined;

    // Wrapper sizing: FIXED when an explicit dimension was requested,
    // FILL when the text wants to fill its own parent (or a maxWidth is set
    // and no fixed width — mirrors CSS block-element fill-then-constrain behaviour),
    // otherwise HUG.
    const wrapperHSizing: "FIXED" | "HUG" | "FILL" =
      layoutSizingHorizontal === "FILL"
        ? "FILL"
        : hasFixedWidth
          ? "FIXED"
          : maxWidth !== undefined
            ? "FILL" // fill up to maxWidth, matching CSS max-width behaviour
            : "HUG";
    const wrapperVSizing: "FIXED" | "HUG" | "FILL" =
      layoutSizingVertical === "FILL"
        ? "FILL"
        : hasFixedHeight
          ? "FIXED"
          : "HUG";

    // Inner text should FILL the wrapper when the wrapper has a defined size
    const innerHSizing: "FILL" | undefined =
      hasFixedWidth || wrapperHSizing === "FILL" ? "FILL" : undefined;
    const innerVSizing: "FILL" | undefined =
      hasFixedHeight || layoutSizingVertical === "FILL" ? "FILL" : undefined;

    const innerDesc: FigmaNodeDescriptor = {
      ...desc,
      properties: {
        ...textRest,
        ...(innerHSizing ? { layoutSizingHorizontal: innerHSizing } : {}),
        ...(innerVSizing ? { layoutSizingVertical: innerVSizing } : {}),
      },
    };

    return {
      type: "FRAME",
      name: `${desc.name}-margin`,
      properties: {
        layoutMode: "VERTICAL",
        layoutSizingHorizontal: wrapperHSizing,
        layoutSizingVertical: wrapperVSizing,
        ...(hasFixedWidth ? { width } : {}),
        ...(hasFixedHeight ? { height } : {}),
        // Frame-level constraints travel to the wrapper
        ...(maxWidth !== undefined ? { maxWidth } : {}),
        ...(minWidth !== undefined ? { minWidth } : {}),
        ...(maxHeight !== undefined ? { maxHeight } : {}),
        ...(minHeight !== undefined ? { minHeight } : {}),
        paddingTop: marginTop ?? 0,
        paddingRight: marginRight ?? 0,
        paddingBottom: marginBottom ?? 0,
        paddingLeft: marginLeft ?? 0,
        fills: [],
      },
      children: [innerDesc],
    };
  }

  // ── Non-TEXT nodes: existing behavior ───────────────────────────────────
  // Strip margins from the inner node
  const innerDesc: FigmaNodeDescriptor = {
    ...desc,
    properties: rest,
  };

  // Determine sizing: if the child wants FILL horizontally, the wrapper should too
  const wrapperHSizing =
    rest.layoutSizingHorizontal === "FILL" ? "FILL" : "HUG";
  const wrapperVSizing = rest.layoutSizingVertical === "FILL" ? "FILL" : "HUG";

  return {
    type: "FRAME",
    name: `${desc.name}-margin`,
    properties: {
      layoutMode: "VERTICAL",
      layoutSizingHorizontal: wrapperHSizing,
      layoutSizingVertical: wrapperVSizing,
      paddingTop: marginTop ?? 0,
      paddingRight: marginRight ?? 0,
      paddingBottom: marginBottom ?? 0,
      paddingLeft: marginLeft ?? 0,
    },
    children: [innerDesc],
  };
}

/**
 * Create a TEXT-type descriptor from a string and optional Tailwind properties.
 * All inherited CSS text styles should already be merged into `props` before calling.
 */
function createTextDescriptor(
  text: string,
  props: FigmaProperties,
  nodeName?: string,
): FigmaNodeDescriptor {
  // Determine fills for the text
  const fills = props.textFills ?? props.fills;
  // Determine variable binding for text fill
  const varTextFill = props.varTextFill ?? props.varFill;

  return {
    type: "TEXT",
    name: nodeName ?? "text",
    properties: {
      characters: text,
      fontSize: props.fontSize ?? 16,
      fontStyle: props.fontStyle ?? "Regular",
      // Only set textAlignHorizontal when explicitly provided.
      // Leaving it undefined allows parent buildFrameLikeDescriptor logic
      // to inject alignment from counterAxisAlignItems (e.g. items-center).
      // The client and Figma default to LEFT when undefined.
      ...(props.textAlignHorizontal
        ? { textAlignHorizontal: props.textAlignHorizontal }
        : {}),
      textAlignVertical: props.textAlignVertical,
      fills: fills,
      opacity: props.opacity,
      textDecoration: props.textDecoration,
      textCase: props.textCase,
      maxLines: props.maxLines,
      textTruncation: props.textTruncation,
      lineHeightPx: props.lineHeightPx,
      lineHeightPercent: props.lineHeightPercent,
      letterSpacing: props.letterSpacing,
      ...(varTextFill ? { varTextFill } : {}),
      // Forward explicit sizing so wrapWithMarginIfNeeded can transfer them to the wrapper
      ...(props.width !== undefined ? { width: props.width } : {}),
      ...(props.height !== undefined ? { height: props.height } : {}),
      ...(props.layoutSizingHorizontal !== undefined
        ? { layoutSizingHorizontal: props.layoutSizingHorizontal }
        : {}),
      ...(props.layoutSizingVertical !== undefined
        ? { layoutSizingVertical: props.layoutSizingVertical }
        : {}),
      // Forward frame-level constraints (Figma TEXT nodes don't support these;
      // wrapWithMarginIfNeeded moves them onto the wrapper FRAME instead)
      ...(props.maxWidth !== undefined ? { maxWidth: props.maxWidth } : {}),
      ...(props.minWidth !== undefined ? { minWidth: props.minWidth } : {}),
      ...(props.maxHeight !== undefined ? { maxHeight: props.maxHeight } : {}),
      ...(props.minHeight !== undefined ? { minHeight: props.minHeight } : {}),
      // Forward margin properties so wrapWithMarginIfNeeded detects them
      ...(props.marginTop !== undefined ? { marginTop: props.marginTop } : {}),
      ...(props.marginRight !== undefined
        ? { marginRight: props.marginRight }
        : {}),
      ...(props.marginBottom !== undefined
        ? { marginBottom: props.marginBottom }
        : {}),
      ...(props.marginLeft !== undefined
        ? { marginLeft: props.marginLeft }
        : {}),
    },
  };
}

/**
 * Flatten mixed text/inline nodes to a single text payload.
 * Returns null if non-inline elements are present.
 */
function flattenTextContent(nodes: HtmlNode[]): string | null {
  const parts: string[] = [];

  const walk = (node: HtmlNode): boolean => {
    if (node.nodeType === NodeType.TEXT_NODE) {
      parts.push(decodeHtmlEntities((node as TextNode).rawText));
      return true;
    }

    if (node.nodeType !== NodeType.ELEMENT_NODE) {
      return true;
    }

    const childEl = node as HTMLElement;
    const childTag = childEl.tagName?.toLowerCase() ?? "";

    if (childTag === "br") {
      parts.push("\n");
      return true;
    }

    // Keep styled inline elements as separate nodes so their styling is preserved.
    if (childEl.getAttribute("class") || childEl.getAttribute("style")) {
      return false;
    }

    if (!INLINE_TEXT_TAGS.has(childTag)) {
      return false;
    }

    for (const nested of childEl.childNodes) {
      if (!walk(nested)) return false;
    }

    return true;
  };

  for (const node of nodes) {
    if (!walk(node)) return null;
  }

  const normalized = parts
    .join("")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .join("\n")
    .trim();

  return normalized.length > 0 ? normalized : null;
}
