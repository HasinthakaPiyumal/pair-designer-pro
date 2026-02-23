import { lookupTailwindColor, extractAlphaModifier } from "./tailwindColors.js";
/**
 * Parse a Tailwind fraction value like "1/2", "1/3", "2/3", etc.
 * Returns the decimal fraction (0-1 range) or null if not a valid fraction.
 */
function parseFractionValue(val) {
    const match = val.match(/^(\d+)\/(\d+)$/);
    if (!match)
        return null;
    const num = parseInt(match[1], 10);
    const denom = parseInt(match[2], 10);
    if (denom === 0)
        return null;
    return num / denom;
}
/**
 * Extract a numeric pixel value from a Tailwind arbitrary value like `[100px]`, `[1.5rem]`, `[50%]`.
 * Returns the pixel number or null if not parseable.
 * Supports: px, rem (×16), em (×16), bare numbers (treated as px).
 * Percentages return null (not directly convertible without a parent reference).
 */
function parseArbitraryValue(raw) {
    // Must be wrapped in brackets
    if (!raw.startsWith("[") || !raw.endsWith("]"))
        return null;
    const inner = raw.slice(1, -1).trim();
    if (inner.length === 0)
        return null;
    if (inner.endsWith("px")) {
        const n = parseFloat(inner);
        return isNaN(n) ? null : n;
    }
    if (inner.endsWith("rem") || inner.endsWith("em")) {
        const n = parseFloat(inner);
        return isNaN(n) ? null : n * 16;
    }
    // Bare number → treat as px
    const n = parseFloat(inner);
    return isNaN(n) ? null : n;
}
/**
 * Maps an array of Tailwind CSS classes to Figma node properties.
 * Supports: backgrounds, text colors, width/height, flex, grid, padding,
 * gap, alignment, border radius, font size, font weight, opacity.
 */
export function mapTailwindClasses(classes) {
    const props = {};
    let bgClipText = false;
    for (let cls of classes) {
        // Strip responsive prefixes (sm:, md:, lg:, xl:, 2xl:)
        cls = cls.replace(/^(sm|md|lg|xl|2xl):/, "");
        // Skip interactive state prefixes entirely — Figma has no hover/focus/active states,
        // so these classes must be discarded rather than applied as default styles.
        if (/^(hover|focus|active|disabled|visited|first|last|odd|even|group-hover|focus-within|focus-visible|placeholder):/.test(cls)) {
            continue;
        }
        // Strip dark: prefix
        cls = cls.replace(/^dark:/, "");
        // --- Display / visibility ---
        if (cls === "hidden") {
            props.visible = false;
            continue;
        }
        if (cls === "block" ||
            cls === "inline-block" ||
            cls === "inline" ||
            cls === "flex" ||
            cls === "inline-flex" ||
            cls === "grid") {
            // handled below for flex/grid; block/inline → set visible
            if (cls === "block" || cls === "inline-block" || cls === "inline") {
                props.visible = true;
                continue;
            }
            // fall through to flex/grid handlers
        }
        // --- Background color ---
        if (cls.startsWith("bg-gradient-to-")) {
            const direction = cls.slice(15); // e.g. "r", "l", "t", "b", "br", "bl", "tr", "tl"
            // Initialize a gradient fill placeholder — actual stops come from from-/via-/to- classes
            if (!props.fills ||
                props.fills.length === 0 ||
                props.fills[0].type !== "GRADIENT_LINEAR") {
                props.fills = [
                    {
                        type: "GRADIENT_LINEAR",
                        gradientDirection: `to-${direction}`,
                        gradientStops: [],
                    },
                ];
            }
            else {
                props.fills[0].gradientDirection = `to-${direction}`;
            }
            continue;
        }
        // --- Gradient color stops ---
        if (cls.startsWith("from-")) {
            const colorStr = cls.slice(5);
            const color = lookupTailwindColor(colorStr);
            if (color) {
                if (!props.fills ||
                    props.fills.length === 0 ||
                    props.fills[0].type !== "GRADIENT_LINEAR") {
                    props.fills = [
                        {
                            type: "GRADIENT_LINEAR",
                            gradientDirection: "to-r",
                            gradientStops: [],
                        },
                    ];
                }
                const stops = props.fills[0].gradientStops;
                // Insert/replace at position 0
                const existing = stops.findIndex((s) => s.position === 0);
                const alpha = extractAlphaModifier(colorStr);
                const stop = { color: { ...color, a: alpha }, position: 0 };
                if (existing >= 0)
                    stops[existing] = stop;
                else
                    stops.unshift(stop);
            }
            continue;
        }
        if (cls.startsWith("via-")) {
            const colorStr = cls.slice(4);
            const color = lookupTailwindColor(colorStr);
            if (color) {
                if (!props.fills ||
                    props.fills.length === 0 ||
                    props.fills[0].type !== "GRADIENT_LINEAR") {
                    props.fills = [
                        {
                            type: "GRADIENT_LINEAR",
                            gradientDirection: "to-r",
                            gradientStops: [],
                        },
                    ];
                }
                const stops = props.fills[0].gradientStops;
                const alpha = extractAlphaModifier(colorStr);
                const stop = { color: { ...color, a: alpha }, position: 0.5 };
                // Remove any existing middle stop and add new
                const existing = stops.findIndex((s) => s.position === 0.5);
                if (existing >= 0)
                    stops[existing] = stop;
                else
                    stops.push(stop);
            }
            continue;
        }
        if (cls.startsWith("to-") && !cls.startsWith("to-[")) {
            // Could be gradient direction remnant or color stop
            const colorStr = cls.slice(3);
            const color = lookupTailwindColor(colorStr);
            if (color) {
                if (!props.fills ||
                    props.fills.length === 0 ||
                    props.fills[0].type !== "GRADIENT_LINEAR") {
                    props.fills = [
                        {
                            type: "GRADIENT_LINEAR",
                            gradientDirection: "to-r",
                            gradientStops: [],
                        },
                    ];
                }
                const stops = props.fills[0].gradientStops;
                const alpha = extractAlphaModifier(colorStr);
                const stop = { color: { ...color, a: alpha }, position: 1 };
                const existing = stops.findIndex((s) => s.position === 1);
                if (existing >= 0)
                    stops[existing] = stop;
                else
                    stops.push(stop);
            }
            continue;
        }
        if (cls === "bg-clip-text") {
            bgClipText = true;
            continue;
        }
        if (cls === "bg-transparent") {
            props.fills = [];
            continue;
        }
        if (cls.startsWith("bg-")) {
            const colorStr = cls.slice(3);
            const color = lookupTailwindColor(colorStr);
            if (color) {
                const alpha = extractAlphaModifier(colorStr);
                const fill = { type: "SOLID", color };
                if (alpha < 1)
                    fill.opacity = alpha;
                props.fills = [fill];
            }
            continue;
        }
        // --- Text color (stored as textFills for child text nodes) ---
        if (cls.startsWith("text-") && !isTextSizeClass(cls)) {
            const colorStr = cls.slice(5);
            // text-transparent: explicitly clear inherited textFills so bg-clip-text gradients work
            if (colorStr === "transparent") {
                props.textFills = [];
                continue;
            }
            const color = lookupTailwindColor(colorStr);
            if (color) {
                const alpha = extractAlphaModifier(colorStr);
                const fill = { type: "SOLID", color };
                if (alpha < 1)
                    fill.opacity = alpha;
                props.textFills = [fill];
            }
            continue;
        }
        // --- Width ---
        if (cls.startsWith("w-")) {
            const val = cls.slice(2);
            if (val === "full") {
                props.layoutSizingHorizontal = "FILL";
            }
            else if (val === "screen") {
                props.width = 1440;
            }
            else if (val === "auto") {
                props.layoutSizingHorizontal = "HUG";
            }
            else if (val === "fit") {
                props.layoutSizingHorizontal = "HUG";
            }
            else if (val === "min") {
                props.layoutSizingHorizontal = "HUG";
            }
            else if (val === "max") {
                props.layoutSizingHorizontal = "FILL";
            }
            else if (val === "px") {
                props.width = 1;
            }
            else if (val.includes("/")) {
                // Fraction widths: w-1/2 → FILL (Figma doesn't have %, use FILL as approximation)
                props.layoutSizingHorizontal = "FILL";
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.width = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.width = num * 4;
                    }
                }
            }
            continue;
        }
        // --- Min width ---
        if (cls.startsWith("min-w-")) {
            const val = cls.slice(6);
            if (val === "0") {
                props.minWidth = 0;
            }
            else if (val === "full") {
                props.minWidth = undefined; // No direct Figma equivalent
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.minWidth = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.minWidth = num * 4;
                    }
                }
            }
            continue;
        }
        // --- Max width (approximate) ---
        if (cls.startsWith("max-w-")) {
            const val = cls.slice(6);
            const mapping = {
                xs: 320,
                sm: 384,
                md: 448,
                lg: 512,
                xl: 576,
                "2xl": 672,
                "3xl": 768,
                "4xl": 896,
                "5xl": 1024,
                "6xl": 1152,
                "7xl": 1280,
                full: 1440,
                screen: 1440,
            };
            if (mapping[val]) {
                props.maxWidth = mapping[val];
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.maxWidth = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.maxWidth = num * 4;
                    }
                }
            }
            continue;
        }
        // --- Height ---
        if (cls.startsWith("h-")) {
            const val = cls.slice(2);
            if (val === "full") {
                props.layoutSizingVertical = "FILL";
            }
            else if (val === "screen") {
                props.height = 900;
            }
            else if (val === "auto") {
                props.layoutSizingVertical = "HUG";
            }
            else if (val === "fit") {
                props.layoutSizingVertical = "HUG";
            }
            else if (val === "min") {
                props.layoutSizingVertical = "HUG";
            }
            else if (val === "max") {
                props.layoutSizingVertical = "FILL";
            }
            else if (val === "px") {
                props.height = 1;
            }
            else if (val.includes("/")) {
                props.layoutSizingVertical = "FILL";
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.height = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.height = num * 4;
                    }
                }
            }
            continue;
        }
        // --- Min height ---
        if (cls.startsWith("min-h-")) {
            const val = cls.slice(6);
            if (val === "0") {
                props.minHeight = 0;
            }
            else if (val === "screen") {
                props.minHeight = 900;
            }
            else if (val === "full") {
                // no direct Figma equivalent
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.minHeight = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.minHeight = num * 4;
                    }
                }
            }
            continue;
        }
        // --- Max height ---
        if (cls.startsWith("max-h-")) {
            const val = cls.slice(6);
            if (val === "screen") {
                props.maxHeight = 900;
            }
            else if (val === "full") {
                // no direct Figma equivalent
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.maxHeight = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.maxHeight = num * 4;
                    }
                }
            }
            continue;
        }
        // --- Flex layout ---
        if (cls === "flex") {
            props.layoutMode = "HORIZONTAL";
            if (props.stretchChildren === undefined)
                props.stretchChildren = true;
            continue;
        }
        if (cls === "flex-col") {
            props.layoutMode = "VERTICAL";
            if (props.stretchChildren === undefined)
                props.stretchChildren = true;
            continue;
        }
        if (cls === "flex-row") {
            props.layoutMode = "HORIZONTAL";
            if (props.stretchChildren === undefined)
                props.stretchChildren = true;
            continue;
        }
        if (cls === "flex-col-reverse") {
            props.layoutMode = "VERTICAL";
            props.reverseChildren = true;
            if (props.stretchChildren === undefined)
                props.stretchChildren = true;
            continue;
        }
        if (cls === "flex-row-reverse") {
            props.layoutMode = "HORIZONTAL";
            props.reverseChildren = true;
            if (props.stretchChildren === undefined)
                props.stretchChildren = true;
            continue;
        }
        if (cls === "flex-wrap") {
            props.layoutWrap = "WRAP";
            continue;
        }
        if (cls === "flex-nowrap") {
            props.layoutWrap = "NO_WRAP";
            continue;
        }
        if (cls === "inline-flex") {
            props.layoutMode = "HORIZONTAL";
            if (props.stretchChildren === undefined)
                props.stretchChildren = true;
            continue;
        }
        // --- Flex sizing for children ---
        if (cls === "flex-1" || cls === "flex-grow") {
            // flex-1/flex-grow: occupy remaining space on the primary axis.
            // Only set layoutGrow here — the client-side applyChildLayoutSizing
            // will set the correct primary-axis sizing to FILL based on parent direction.
            props.layoutGrow = 1;
            continue;
        }
        if (cls === "flex-shrink" || cls === "shrink") {
            // Allow shrink — no direct Figma equivalent (elements can't shrink below fixed size)
            continue;
        }
        if (cls === "flex-shrink-0" || cls === "shrink-0") {
            // Keep as fixed
            continue;
        }
        if (cls === "flex-none") {
            // flex: none — don't grow, don't shrink
            props.layoutGrow = 0;
            continue;
        }
        if (cls === "flex-auto") {
            // flex: auto — grow and shrink along primary axis
            props.layoutGrow = 1;
            continue;
        }
        if (cls === "flex-initial") {
            // flex: initial — can shrink, no grow
            props.layoutGrow = 0;
            continue;
        }
        // --- Grid layout (simulated with nested auto-layout) ---
        if (cls === "grid") {
            props.layoutMode = "VERTICAL";
            continue;
        }
        if (cls.startsWith("grid-cols-")) {
            const cols = parseInt(cls.slice(10), 10);
            if (!isNaN(cols)) {
                props.gridColumns = cols;
                props.layoutMode = "VERTICAL";
            }
            continue;
        }
        // --- Gap / spacing ---
        if (cls.startsWith("gap-")) {
            const val = cls.slice(4);
            if (val.startsWith("x-") || val.startsWith("y-")) {
                const axis = val[0]; // 'x' or 'y'
                const inner = val.slice(2);
                const arb = parseArbitraryValue(inner);
                const px = arb !== null
                    ? arb
                    : (() => {
                        const n = parseFloat(inner);
                        return isNaN(n) ? null : n * 4;
                    })();
                if (px !== null) {
                    // Route to primary vs counter axis based on layout direction:
                    // flex-col (VERTICAL): y = primary → itemSpacing, x = cross → counterAxisSpacing
                    // flex-row (HORIZONTAL): x = primary → itemSpacing, y = cross → counterAxisSpacing
                    const isVertical = props.layoutMode === "VERTICAL";
                    const isPrimary = (axis === "y" && isVertical) || (axis === "x" && !isVertical);
                    if (isPrimary) {
                        props.itemSpacing = px;
                    }
                    else {
                        props.counterAxisSpacing = px;
                    }
                }
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.itemSpacing = arb;
                }
                else {
                    const num = parseFloat(val);
                    if (!isNaN(num)) {
                        props.itemSpacing = num * 4;
                    }
                }
            }
            continue;
        }
        if (cls.startsWith("space-x-") || cls.startsWith("space-y-")) {
            const num = parseFloat(cls.split("-").pop());
            if (!isNaN(num)) {
                props.itemSpacing = num * 4;
            }
            continue;
        }
        // --- Padding ---
        if (cls.startsWith("p-") &&
            !cls.startsWith("px-") &&
            !cls.startsWith("py-") &&
            !cls.startsWith("pt-") &&
            !cls.startsWith("pr-") &&
            !cls.startsWith("pb-") &&
            !cls.startsWith("pl-")) {
            const val = cls.slice(2);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.paddingTop = px;
                props.paddingRight = px;
                props.paddingBottom = px;
                props.paddingLeft = px;
            }
            continue;
        }
        if (cls.startsWith("px-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.paddingLeft = px;
                props.paddingRight = px;
            }
            continue;
        }
        if (cls.startsWith("py-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.paddingTop = px;
                props.paddingBottom = px;
            }
            continue;
        }
        if (cls.startsWith("pt-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.paddingTop = px;
            continue;
        }
        if (cls.startsWith("pr-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.paddingRight = px;
            continue;
        }
        if (cls.startsWith("pb-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.paddingBottom = px;
            continue;
        }
        if (cls.startsWith("pl-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.paddingLeft = px;
            continue;
        }
        // --- Alignment (justify/items) ---
        if (cls === "justify-start") {
            props.primaryAxisAlignItems = "MIN";
            continue;
        }
        if (cls === "justify-center") {
            props.primaryAxisAlignItems = "CENTER";
            continue;
        }
        if (cls === "justify-end") {
            props.primaryAxisAlignItems = "MAX";
            continue;
        }
        if (cls === "justify-between") {
            props.primaryAxisAlignItems = "SPACE_BETWEEN";
            continue;
        }
        if (cls === "items-start") {
            props.counterAxisAlignItems = "MIN";
            props.stretchChildren = false;
            continue;
        }
        if (cls === "items-center") {
            props.counterAxisAlignItems = "CENTER";
            props.stretchChildren = false;
            continue;
        }
        if (cls === "items-end") {
            props.counterAxisAlignItems = "MAX";
            props.stretchChildren = false;
            continue;
        }
        if (cls === "items-stretch") {
            // Default CSS align-items: stretch — children fill the cross axis
            props.stretchChildren = true;
            continue;
        }
        if (cls === "items-baseline") {
            // No Figma equivalent; approximate with MIN
            props.counterAxisAlignItems = "MIN";
            props.stretchChildren = false;
            continue;
        }
        // --- Text alignment ---
        if (cls === "text-left") {
            props.textAlignHorizontal = "LEFT";
            continue;
        }
        if (cls === "text-center") {
            props.textAlignHorizontal = "CENTER";
            continue;
        }
        if (cls === "text-right") {
            props.textAlignHorizontal = "RIGHT";
            continue;
        }
        if (cls === "text-justify") {
            props.textAlignHorizontal = "JUSTIFIED";
            continue;
        }
        // --- Border radius ---
        if (cls === "rounded-none") {
            props.cornerRadius = 0;
            continue;
        }
        if (cls === "rounded-sm") {
            props.cornerRadius = 2;
            continue;
        }
        if (cls === "rounded" || cls === "rounded-md") {
            props.cornerRadius = 6;
            continue;
        }
        if (cls === "rounded-lg") {
            props.cornerRadius = 8;
            continue;
        }
        if (cls === "rounded-xl") {
            props.cornerRadius = 12;
            continue;
        }
        if (cls === "rounded-2xl") {
            props.cornerRadius = 16;
            continue;
        }
        if (cls === "rounded-3xl") {
            props.cornerRadius = 24;
            continue;
        }
        if (cls === "rounded-full") {
            props.cornerRadius = 9999;
            continue;
        }
        if (cls.startsWith("rounded-[")) {
            const arb = parseArbitraryValue(cls.slice(8));
            if (arb !== null) {
                props.cornerRadius = arb;
            }
            continue;
        }
        // --- Per-corner and per-side border radius ---
        // Handles: rounded-t-*, rounded-b-*, rounded-l-*, rounded-r-*
        //          rounded-tl-*, rounded-tr-*, rounded-bl-*, rounded-br-*
        if (cls.startsWith("rounded-")) {
            const rest = cls.slice(8); // portion after "rounded-"
            const namedSizes = {
                "": 6,
                none: 0,
                sm: 2,
                md: 6,
                lg: 8,
                xl: 12,
                "2xl": 16,
                "3xl": 24,
                full: 9999,
            };
            const resolveCornerSize = (s) => {
                if (namedSizes[s] !== undefined)
                    return namedSizes[s];
                if (s.startsWith("["))
                    return parseArbitraryValue(s);
                const n = parseFloat(s);
                return isNaN(n) ? null : n * 4;
            };
            const parseSide = (r, side) => {
                if (r === side)
                    return 6; // e.g. "rounded-t" alone
                if (r.startsWith(side + "-"))
                    return resolveCornerSize(r.slice(side.length + 1));
                return null;
            };
            let rv;
            if ((rv = parseSide(rest, "t")) !== null) {
                props.topLeftRadius = rv;
                props.topRightRadius = rv;
            }
            else if ((rv = parseSide(rest, "b")) !== null) {
                props.bottomLeftRadius = rv;
                props.bottomRightRadius = rv;
            }
            else if ((rv = parseSide(rest, "l")) !== null) {
                props.topLeftRadius = rv;
                props.bottomLeftRadius = rv;
            }
            else if ((rv = parseSide(rest, "r")) !== null) {
                props.topRightRadius = rv;
                props.bottomRightRadius = rv;
            }
            else if ((rv = parseSide(rest, "tl")) !== null) {
                props.topLeftRadius = rv;
            }
            else if ((rv = parseSide(rest, "tr")) !== null) {
                props.topRightRadius = rv;
            }
            else if ((rv = parseSide(rest, "bl")) !== null) {
                props.bottomLeftRadius = rv;
            }
            else if ((rv = parseSide(rest, "br")) !== null) {
                props.bottomRightRadius = rv;
            }
            continue;
        }
        if (cls.startsWith("text-[")) {
            // Distinguish arbitrary sizes (text-[14px]) from arbitrary colors (text-[#FFD700]).
            // Colors start with # or rgb — let them fall through to the text color handler.
            const bracketContent = cls.slice(6, -1).split("/")[0].trim();
            if (!bracketContent.startsWith("#") &&
                !bracketContent.startsWith("rgb")) {
                const arb = parseArbitraryValue(cls.slice(5));
                if (arb !== null) {
                    props.fontSize = arb;
                }
                continue;
            }
        }
        // --- Font size ---
        if (cls === "text-xs") {
            props.fontSize = 12;
            continue;
        }
        if (cls === "text-sm") {
            props.fontSize = 14;
            continue;
        }
        if (cls === "text-base") {
            props.fontSize = 16;
            continue;
        }
        if (cls === "text-lg") {
            props.fontSize = 18;
            continue;
        }
        if (cls === "text-xl") {
            props.fontSize = 20;
            continue;
        }
        if (cls === "text-2xl") {
            props.fontSize = 24;
            continue;
        }
        if (cls === "text-3xl") {
            props.fontSize = 30;
            continue;
        }
        if (cls === "text-4xl") {
            props.fontSize = 36;
            continue;
        }
        if (cls === "text-5xl") {
            props.fontSize = 48;
            continue;
        }
        if (cls === "text-6xl") {
            props.fontSize = 60;
            continue;
        }
        if (cls === "text-7xl") {
            props.fontSize = 72;
            continue;
        }
        if (cls === "text-8xl") {
            props.fontSize = 96;
            continue;
        }
        if (cls === "text-9xl") {
            props.fontSize = 128;
            continue;
        }
        // --- Font weight ---
        if (cls === "font-thin") {
            props.fontStyle = "Thin";
            continue;
        }
        if (cls === "font-extralight") {
            props.fontStyle = "ExtraLight";
            continue;
        }
        if (cls === "font-light") {
            props.fontStyle = "Light";
            continue;
        }
        if (cls === "font-normal") {
            props.fontStyle = "Regular";
            continue;
        }
        if (cls === "font-medium") {
            props.fontStyle = "Medium";
            continue;
        }
        if (cls === "font-semibold") {
            props.fontStyle = "SemiBold";
            continue;
        }
        if (cls === "font-bold") {
            props.fontStyle = "Bold";
            continue;
        }
        if (cls === "font-extrabold") {
            props.fontStyle = "ExtraBold";
            continue;
        }
        if (cls === "font-black") {
            props.fontStyle = "Black";
            continue;
        }
        // --- Opacity ---
        if (cls.startsWith("opacity-")) {
            const val = cls.slice(8);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                // Arbitrary values like [0.85] are already 0-1; values like [50] should be /100
                props.opacity = arb > 1 ? Math.min(arb / 100, 1) : arb;
            }
            else {
                const num = parseInt(val, 10);
                if (!isNaN(num)) {
                    props.opacity = num / 100;
                }
            }
            continue;
        }
        // --- Overflow ---
        if (cls === "overflow-hidden") {
            props.clipsContent = true;
            continue;
        }
        if (cls === "overflow-clip") {
            props.clipsContent = true;
            continue;
        }
        if (cls === "overflow-auto" ||
            cls === "overflow-scroll" ||
            cls === "overflow-visible") {
            props.clipsContent = cls !== "overflow-visible";
            continue;
        }
        if (cls === "overflow-x-hidden" ||
            cls === "overflow-y-hidden" ||
            cls === "overflow-x-auto" ||
            cls === "overflow-y-auto" ||
            cls === "overflow-x-scroll" ||
            cls === "overflow-y-scroll") {
            props.clipsContent = true;
            continue;
        }
        // --- Text truncation ---
        if (cls === "truncate" || cls === "text-ellipsis") {
            props.textTruncation = "ENDING";
            continue;
        }
        if (cls.startsWith("line-clamp-")) {
            const n = parseInt(cls.slice(11), 10);
            if (!isNaN(n)) {
                props.textTruncation = "ENDING";
                props.maxLines = n;
            }
            continue;
        }
        // --- Line height (leading) ---
        if (cls.startsWith("leading-")) {
            const val = cls.slice(8);
            const leadingMap = {
                "3": 12,
                "4": 16,
                "5": 20,
                "6": 24,
                "7": 28,
                "8": 32,
                "9": 36,
                "10": 40,
                none: 100,
                tight: 125,
                snug: 137.5,
                normal: 150,
                relaxed: 162.5,
                loose: 200,
            };
            if (leadingMap[val] !== undefined) {
                const v = leadingMap[val];
                // Numeric keys ("3".."10") map to fixed px values; named keys map to % of font size
                const isNumericKey = /^\d+$/.test(val);
                if (isNumericKey) {
                    props.lineHeightPx = v;
                }
                else {
                    props.lineHeightPercent = v;
                }
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.lineHeightPx = arb;
                }
            }
            continue;
        }
        // --- Letter spacing (tracking) ---
        if (cls.startsWith("tracking-")) {
            const val = cls.slice(9);
            const trackingMap = {
                tighter: -0.8,
                tight: -0.4,
                normal: 0,
                wide: 0.4,
                wider: 0.8,
                widest: 1.6,
            };
            if (trackingMap[val] !== undefined) {
                props.letterSpacing = trackingMap[val];
            }
            else {
                const arb = parseArbitraryValue(val);
                if (arb !== null) {
                    props.letterSpacing = arb;
                }
            }
            continue;
        }
        // --- Borders ---
        if (cls === "border") {
            props.strokeWeight = 1;
            props.strokeAlign = "INSIDE";
            if (!props.strokes) {
                props.strokes = [
                    { type: "SOLID", color: { r: 0.89, g: 0.89, b: 0.92 } },
                ]; // gray-200 default
            }
            continue;
        }
        if (cls === "border-0") {
            props.strokeWeight = 0;
            continue;
        }
        if (cls === "border-2") {
            props.strokeWeight = 2;
            props.strokeAlign = "INSIDE";
            if (!props.strokes)
                props.strokes = [
                    { type: "SOLID", color: { r: 0.89, g: 0.89, b: 0.92 } },
                ];
            continue;
        }
        if (cls === "border-4") {
            props.strokeWeight = 4;
            props.strokeAlign = "INSIDE";
            if (!props.strokes)
                props.strokes = [
                    { type: "SOLID", color: { r: 0.89, g: 0.89, b: 0.92 } },
                ];
            continue;
        }
        if (cls === "border-8") {
            props.strokeWeight = 8;
            props.strokeAlign = "INSIDE";
            if (!props.strokes)
                props.strokes = [
                    { type: "SOLID", color: { r: 0.89, g: 0.89, b: 0.92 } },
                ];
            continue;
        }
        // border-[Npx] (arbitrary width) or border-[#hex]/opacity (arbitrary color)
        if (cls.startsWith("border-[")) {
            // Determine if this is an arbitrary color or an arbitrary width.
            // Extract the bracket content (everything from '[' up to the matching ']')
            const bracketEnd = cls.indexOf("]");
            const bracketContent = bracketEnd !== -1 ? cls.slice(8, bracketEnd) : "";
            const isColor = bracketContent.startsWith("#") || bracketContent.startsWith("rgb");
            if (isColor) {
                // Arbitrary border color: border-[#FFD700]/20, border-[#ff0000], border-[rgb(255,0,0)]
                // colorStr includes the brackets and any /opacity suffix: "[#FFD700]/20"
                const colorStr = cls.slice(7); // starts at "[..."
                const color = lookupTailwindColor(colorStr);
                if (color) {
                    const alpha = extractAlphaModifier(colorStr);
                    const fill = { type: "SOLID", color };
                    if (alpha < 1)
                        fill.opacity = alpha;
                    props.strokes = [fill];
                    if (props.strokeWeight === undefined) {
                        props.strokeWeight = 1;
                        props.strokeAlign = "INSIDE";
                    }
                }
            }
            else {
                // Arbitrary border width: border-[2px], border-[3]
                const arb = parseArbitraryValue(cls.slice(7));
                if (arb !== null) {
                    props.strokeWeight = arb;
                    props.strokeAlign = "INSIDE";
                    if (!props.strokes)
                        props.strokes = [
                            { type: "SOLID", color: { r: 0.89, g: 0.89, b: 0.92 } },
                        ];
                }
            }
            continue;
        }
        // Per-side borders: border-t, border-r, border-b, border-l (and border-t-2, etc.)
        if (/^border-(t|r|b|l)(-\d+)?$/.test(cls)) {
            const parts = cls.split("-");
            const side = parts[1]; // t, r, b, l
            const weight = parts[2] ? parseInt(parts[2], 10) : 1;
            if (side === "t")
                props.strokeTopWeight = weight;
            else if (side === "r")
                props.strokeRightWeight = weight;
            else if (side === "b")
                props.strokeBottomWeight = weight;
            else if (side === "l")
                props.strokeLeftWeight = weight;
            props.strokeAlign = "INSIDE";
            if (!props.strokes)
                props.strokes = [
                    { type: "SOLID", color: { r: 0.89, g: 0.89, b: 0.92 } },
                ];
            continue;
        }
        // --- Borders: Dashed & Dotted (must be BEFORE the border-color catch-all) ---
        if (cls === "border-dashed") {
            props.dashPattern = [4, 4];
            continue;
        }
        if (cls === "border-dotted") {
            props.dashPattern = [2, 2];
            continue;
        }
        if (cls === "border-solid") {
            props.dashPattern = undefined;
            continue;
        }
        if (cls === "border-none") {
            props.strokeWeight = 0;
            props.strokes = [];
            continue;
        }
        // Border color: border-{color} (e.g., border-gray-300, border-red-500, border-[#ff0000])
        if (cls.startsWith("border-") &&
            !cls.startsWith("border-t") &&
            !cls.startsWith("border-r") &&
            !cls.startsWith("border-b") &&
            !cls.startsWith("border-l") &&
            !cls.startsWith("border-[")) {
            const colorStr = cls.slice(7);
            const color = lookupTailwindColor(colorStr);
            if (color) {
                const alpha = extractAlphaModifier(colorStr);
                const fill = { type: "SOLID", color };
                if (alpha < 1)
                    fill.opacity = alpha;
                props.strokes = [fill];
                if (props.strokeWeight === undefined) {
                    props.strokeWeight = 1;
                    props.strokeAlign = "INSIDE";
                }
            }
            continue;
        }
        // --- Shadows ---
        if (cls === "shadow-sm") {
            props.effects = [
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.05 },
                    offset: { x: 0, y: 1 },
                    radius: 2,
                    spread: 0,
                    visible: true,
                },
            ];
            continue;
        }
        if (cls === "shadow" || cls === "shadow-md") {
            props.effects = [
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.1 },
                    offset: { x: 0, y: 4 },
                    radius: 6,
                    spread: -1,
                    visible: true,
                },
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.1 },
                    offset: { x: 0, y: 2 },
                    radius: 4,
                    spread: -2,
                    visible: true,
                },
            ];
            continue;
        }
        if (cls === "shadow-lg") {
            props.effects = [
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.1 },
                    offset: { x: 0, y: 10 },
                    radius: 15,
                    spread: -3,
                    visible: true,
                },
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.1 },
                    offset: { x: 0, y: 4 },
                    radius: 6,
                    spread: -4,
                    visible: true,
                },
            ];
            continue;
        }
        if (cls === "shadow-xl") {
            props.effects = [
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.1 },
                    offset: { x: 0, y: 20 },
                    radius: 25,
                    spread: -5,
                    visible: true,
                },
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.1 },
                    offset: { x: 0, y: 8 },
                    radius: 10,
                    spread: -6,
                    visible: true,
                },
            ];
            continue;
        }
        if (cls === "shadow-2xl") {
            props.effects = [
                {
                    type: "DROP_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.25 },
                    offset: { x: 0, y: 25 },
                    radius: 50,
                    spread: -12,
                    visible: true,
                },
            ];
            continue;
        }
        if (cls === "shadow-inner") {
            props.effects = [
                {
                    type: "INNER_SHADOW",
                    color: { r: 0, g: 0, b: 0, a: 0.05 },
                    offset: { x: 0, y: 2 },
                    radius: 4,
                    visible: true,
                },
            ];
            continue;
        }
        if (cls === "shadow-none") {
            props.effects = [];
            continue;
        }
        // Colored shadows: shadow-{color}-{shade}[/{opacity}]
        // e.g., shadow-blue-500/20, shadow-red-300
        if (cls.startsWith("shadow-")) {
            const colorStr = cls.slice(7);
            const color = lookupTailwindColor(colorStr);
            if (color) {
                const alpha = extractAlphaModifier(colorStr);
                const shadowColor = { ...color, a: alpha };
                if (props.effects && props.effects.length > 0) {
                    // Apply color to existing shadow effects
                    for (const effect of props.effects) {
                        if (effect.type === "DROP_SHADOW" ||
                            effect.type === "INNER_SHADOW") {
                            effect.color = shadowColor;
                        }
                    }
                }
                else {
                    // No shadow yet — create a default medium shadow with this color
                    props.effects = [
                        {
                            type: "DROP_SHADOW",
                            color: shadowColor,
                            offset: { x: 0, y: 4 },
                            radius: 6,
                            spread: -1,
                            visible: true,
                        },
                        {
                            type: "DROP_SHADOW",
                            color: shadowColor,
                            offset: { x: 0, y: 2 },
                            radius: 4,
                            spread: -2,
                            visible: true,
                        },
                    ];
                }
                continue;
            }
        }
        // --- Effects: Blurs ---
        if (cls === "blur" || cls === "blur-none" || cls.startsWith("blur-")) {
            if (cls === "blur-none") {
                props.effects = (props.effects || []).filter((e) => e.type !== "LAYER_BLUR");
                continue;
            }
            const blurMap = {
                blur: 8,
                "blur-sm": 4,
                "blur-md": 12,
                "blur-lg": 16,
                "blur-xl": 24,
                "blur-2xl": 40,
                "blur-3xl": 64,
            };
            let radius = blurMap[cls];
            if (radius === undefined) {
                // Arbitrary value: blur-[120px]
                if (cls.startsWith("blur-[")) {
                    const arb = parseArbitraryValue(cls.slice(5));
                    radius = arb ?? 8;
                }
                else {
                    radius = 8;
                }
            }
            props.effects = props.effects || [];
            props.effects.push({ type: "LAYER_BLUR", radius, visible: true });
            continue;
        }
        if (cls === "backdrop-blur" ||
            cls === "backdrop-blur-none" ||
            cls.startsWith("backdrop-blur-")) {
            if (cls === "backdrop-blur-none") {
                props.effects = (props.effects || []).filter((e) => e.type !== "BACKGROUND_BLUR");
                continue;
            }
            const bdMap = {
                "backdrop-blur": 8,
                "backdrop-blur-sm": 4,
                "backdrop-blur-md": 12,
                "backdrop-blur-lg": 16,
                "backdrop-blur-xl": 24,
                "backdrop-blur-2xl": 40,
                "backdrop-blur-3xl": 64,
            };
            let radius = bdMap[cls];
            if (radius === undefined) {
                // Arbitrary value: backdrop-blur-[40px]
                if (cls.startsWith("backdrop-blur-[")) {
                    const arb = parseArbitraryValue(cls.slice(14));
                    radius = arb ?? 8;
                }
                else {
                    radius = 8;
                }
            }
            props.effects = props.effects || [];
            props.effects.push({ type: "BACKGROUND_BLUR", radius, visible: true });
            continue;
        }
        // --- Positioning ---
        if (cls === "relative") {
            props.layoutPositioning = "AUTO";
            continue;
        }
        if (cls === "absolute") {
            props.layoutPositioning = "ABSOLUTE";
            continue;
        }
        if (cls === "fixed") {
            props.layoutPositioning = "ABSOLUTE";
            continue;
        }
        if (cls === "sticky") {
            // No Figma equivalent; treat as auto
            props.layoutPositioning = "AUTO";
            continue;
        }
        // Position offsets: top-N, right-N, bottom-N, left-N (and negative variants)
        // Also handles fraction values like top-1/2 (50%), left-1/3 (33.33%), etc.
        if (cls.startsWith("-top-")) {
            const val = cls.slice(5);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.y = -arb;
            }
            else {
                const frac = parseFractionValue(val);
                if (frac !== null) {
                    props.yPercent = -(frac * 100);
                }
                else {
                    const n = parseFloat(val);
                    if (!isNaN(n))
                        props.y = -(n * 4);
                }
            }
            continue;
        }
        if (cls.startsWith("top-")) {
            const val = cls.slice(4);
            if (val === "0") {
                props.y = 0;
                continue;
            }
            if (val === "full") {
                props.yPercent = 100;
                continue;
            }
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.y = arb;
            }
            else {
                const frac = parseFractionValue(val);
                if (frac !== null) {
                    props.yPercent = frac * 100;
                }
                else {
                    const n = parseFloat(val);
                    if (!isNaN(n))
                        props.y = n * 4;
                }
            }
            continue;
        }
        if (cls.startsWith("-left-")) {
            const val = cls.slice(6);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.x = -arb;
            }
            else {
                const frac = parseFractionValue(val);
                if (frac !== null) {
                    props.xPercent = -(frac * 100);
                }
                else {
                    const n = parseFloat(val);
                    if (!isNaN(n))
                        props.x = -(n * 4);
                }
            }
            continue;
        }
        if (cls.startsWith("left-")) {
            const val = cls.slice(5);
            if (val === "0") {
                props.x = 0;
                continue;
            }
            if (val === "full") {
                props.xPercent = 100;
                continue;
            }
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.x = arb;
            }
            else {
                const frac = parseFractionValue(val);
                if (frac !== null) {
                    props.xPercent = frac * 100;
                }
                else {
                    const n = parseFloat(val);
                    if (!isNaN(n))
                        props.x = n * 4;
                }
            }
            continue;
        }
        if (cls.startsWith("-right-")) {
            const val = cls.slice(7);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.rightOffset = -arb;
            }
            else {
                const n = parseFloat(val);
                if (!isNaN(n))
                    props.rightOffset = -(n * 4);
            }
            continue;
        }
        if (cls.startsWith("right-")) {
            const val = cls.slice(6);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.rightOffset = arb;
            }
            else {
                const n = parseFloat(val);
                if (!isNaN(n))
                    props.rightOffset = n * 4;
            }
            continue;
        }
        if (cls.startsWith("-bottom-")) {
            const val = cls.slice(8);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.bottomOffset = -arb;
            }
            else {
                const n = parseFloat(val);
                if (!isNaN(n))
                    props.bottomOffset = -(n * 4);
            }
            continue;
        }
        if (cls.startsWith("bottom-")) {
            const val = cls.slice(7);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.bottomOffset = arb;
            }
            else {
                const n = parseFloat(val);
                if (!isNaN(n))
                    props.bottomOffset = n * 4;
            }
            continue;
        }
        if (cls.startsWith("inset-x-")) {
            const val = cls.slice(8);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.x = px;
                props.rightOffset = px;
            }
            continue;
        }
        if (cls.startsWith("inset-y-")) {
            const val = cls.slice(8);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.y = px;
                props.bottomOffset = px;
            }
            continue;
        }
        if (cls.startsWith("inset-")) {
            const val = cls.slice(6);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.x = px;
                props.y = px;
                props.rightOffset = px;
                props.bottomOffset = px;
            }
            continue;
        }
        // z-index (no Figma equivalent; skip)
        if (cls.startsWith("z-")) {
            continue;
        }
        // --- Justify around / evenly / stretch ---
        if (cls === "justify-around" || cls === "justify-evenly") {
            props.primaryAxisAlignItems = "SPACE_BETWEEN"; // closest Figma approximation
            continue;
        }
        if (cls === "justify-stretch") {
            props.primaryAxisAlignItems = "SPACE_BETWEEN"; // closest Figma approximation
            continue;
        }
        // --- place-items / place-content / justify-items ---
        if (cls.startsWith("place-items-")) {
            const val = cls.slice(12);
            if (val === "center") {
                props.primaryAxisAlignItems = "CENTER";
                props.counterAxisAlignItems = "CENTER";
                props.stretchChildren = false;
            }
            else if (val === "start") {
                props.primaryAxisAlignItems = "MIN";
                props.counterAxisAlignItems = "MIN";
                props.stretchChildren = false;
            }
            else if (val === "end") {
                props.primaryAxisAlignItems = "MAX";
                props.counterAxisAlignItems = "MAX";
                props.stretchChildren = false;
            }
            else if (val === "stretch") {
                props.stretchChildren = true;
            }
            continue;
        }
        if (cls.startsWith("place-content-")) {
            const val = cls.slice(14);
            if (val === "center") {
                props.primaryAxisAlignItems = "CENTER";
                props.counterAxisAlignItems = "CENTER";
                props.stretchChildren = false;
            }
            else if (val === "start") {
                props.primaryAxisAlignItems = "MIN";
            }
            else if (val === "end") {
                props.primaryAxisAlignItems = "MAX";
            }
            else if (val === "between") {
                props.primaryAxisAlignItems = "SPACE_BETWEEN";
            }
            continue;
        }
        if (cls.startsWith("justify-items-")) {
            const val = cls.slice(14);
            if (val === "center") {
                props.counterAxisAlignItems = "CENTER";
                props.stretchChildren = false;
            }
            else if (val === "start") {
                props.counterAxisAlignItems = "MIN";
                props.stretchChildren = false;
            }
            else if (val === "end") {
                props.counterAxisAlignItems = "MAX";
                props.stretchChildren = false;
            }
            else if (val === "stretch") {
                props.stretchChildren = true;
            }
            continue;
        }
        // --- Self alignment ---
        if (cls === "self-start") {
            props.layoutAlign = "MIN";
            continue;
        }
        if (cls === "self-center") {
            props.layoutAlign = "CENTER";
            continue;
        }
        if (cls === "self-end") {
            props.layoutAlign = "MAX";
            continue;
        }
        if (cls === "self-stretch") {
            props.layoutAlign = "STRETCH";
            continue;
        }
        if (cls === "self-auto") {
            props.layoutAlign = "INHERIT";
            continue;
        }
        // --- Flex grow/shrink/basis ---
        if (cls.startsWith("flex-[")) {
            // flex-[N] → layoutGrow
            const arb = parseArbitraryValue(cls.slice(5));
            if (arb !== null) {
                props.layoutGrow = arb;
                props.layoutSizingHorizontal = "FILL";
            }
            continue;
        }
        if (cls.startsWith("basis-")) {
            const val = cls.slice(6);
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                props.width = arb;
            }
            else if (val === "full") {
                props.layoutSizingHorizontal = "FILL";
            }
            else if (val === "auto") {
                props.layoutSizingHorizontal = "HUG";
            }
            else if (val.includes("/")) {
                // Fractional basis (e.g., basis-1/2): use FILL as closest approximation
                props.layoutSizingHorizontal = "FILL";
            }
            else {
                const num = parseFloat(val);
                if (!isNaN(num))
                    props.width = num * 4;
            }
            continue;
        }
        if (cls.startsWith("grow-[")) {
            const arb = parseArbitraryValue(cls.slice(5));
            if (arb !== null)
                props.layoutGrow = arb;
            continue;
        }
        if (cls === "grow") {
            props.layoutGrow = 1;
            props.layoutSizingHorizontal = "FILL";
            props.layoutSizingVertical = "FILL";
            continue;
        }
        if (cls === "grow-0") {
            props.layoutGrow = 0;
            continue;
        }
        // --- Grid column span ---
        if (cls.startsWith("col-span-")) {
            const n = parseInt(cls.slice(9), 10);
            if (!isNaN(n)) {
                props.gridColumnSpan = n;
            }
            continue;
        }
        // --- Margins (stored and converted to wrapper padding by the parser) ---
        // Negative margins: -mt-N, -mb-N, -ml-N, -mr-N
        if (cls.startsWith("-mt-")) {
            const val = cls.slice(4);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginTop = -px;
            continue;
        }
        if (cls.startsWith("-mb-")) {
            const val = cls.slice(4);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginBottom = -px;
            continue;
        }
        if (cls.startsWith("-ml-")) {
            const val = cls.slice(4);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginLeft = -px;
            continue;
        }
        if (cls.startsWith("-mr-")) {
            const val = cls.slice(4);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginRight = -px;
            continue;
        }
        if (cls.startsWith("-mx-")) {
            const val = cls.slice(4);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.marginLeft = -px;
                props.marginRight = -px;
            }
            continue;
        }
        if (cls.startsWith("-my-")) {
            const val = cls.slice(4);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.marginTop = -px;
                props.marginBottom = -px;
            }
            continue;
        }
        if (cls.startsWith("mt-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginTop = px;
            continue;
        }
        if (cls.startsWith("mb-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginBottom = px;
            continue;
        }
        if (cls.startsWith("ml-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginLeft = px;
            continue;
        }
        if (cls.startsWith("mr-")) {
            const val = cls.slice(3);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null)
                props.marginRight = px;
            continue;
        }
        if (cls.startsWith("mx-")) {
            const val = cls.slice(3);
            if (val === "auto") {
                // mx-auto: center horizontally — map to layoutAlign CENTER
                props.layoutAlign = "CENTER";
                continue;
            }
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.marginLeft = px;
                props.marginRight = px;
            }
            continue;
        }
        if (cls.startsWith("my-")) {
            const val = cls.slice(3);
            if (val === "auto") {
                // my-auto: center vertically — approximate with layoutAlign CENTER
                props.layoutAlign = "CENTER";
                continue;
            }
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.marginTop = px;
                props.marginBottom = px;
            }
            continue;
        }
        if (cls === "m-auto") {
            props.layoutAlign = "CENTER";
            continue;
        }
        if (/^m-\d/.test(cls) || cls.startsWith("m-[")) {
            const val = cls.slice(2);
            const arb = parseArbitraryValue(val);
            const px = arb !== null
                ? arb
                : (() => {
                    const n = parseFloat(val);
                    return isNaN(n) ? null : n * 4;
                })();
            if (px !== null) {
                props.marginTop = px;
                props.marginRight = px;
                props.marginBottom = px;
                props.marginLeft = px;
            }
            continue;
        }
        // --- Gap x/y ---
        if (cls.startsWith("gap-x-") || cls.startsWith("gap-y-")) {
            // Already handled above in gap- section, but let's be safe
            continue;
        }
        // --- Ring (approximate as border) ---
        if (cls.startsWith("ring-") || cls === "ring") {
            // ring → thin border-like effect; approximate with stroke
            if (cls === "ring" || cls === "ring-2") {
                props.strokeWeight = props.strokeWeight ?? 2;
                props.strokeAlign = "OUTSIDE";
            }
            continue;
        }
        // --- Divide (approximate as border on children — skip for now) ---
        if (cls.startsWith("divide-")) {
            continue;
        }
        // --- Transitions / animations (no Figma equivalent) ---
        if (cls.startsWith("transition") ||
            cls.startsWith("duration-") ||
            cls.startsWith("ease-") ||
            cls.startsWith("delay-") ||
            cls.startsWith("animate-")) {
            continue;
        }
        // --- Cursor (no Figma equivalent) ---
        if (cls.startsWith("cursor-")) {
            continue;
        }
        // --- Whitespace / word break ---
        if (cls === "whitespace-nowrap") {
            props.maxLines = 1;
            continue;
        }
        if (cls.startsWith("whitespace-") || cls.startsWith("break-")) {
            continue;
        }
        // --- Select (no Figma equivalent) ---
        if (cls.startsWith("select-")) {
            continue;
        }
        // --- Appearance / outline (no Figma equivalent) ---
        if (cls.startsWith("outline") || cls.startsWith("appearance-")) {
            continue;
        }
        // --- Transform: translate-x / translate-y ---
        // These are critical for centering patterns like `top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2`.
        // Convert to x/y pixel offsets (when element dimensions are known) or
        // store as percentage for client-side resolution.
        if (cls.startsWith("translate-x-") ||
            cls.startsWith("translate-y-") ||
            cls.startsWith("-translate-x-") ||
            cls.startsWith("-translate-y-")) {
            const isNeg = cls.startsWith("-");
            const stripped = isNeg ? cls.slice(1) : cls; // remove leading minus
            const isX = stripped.startsWith("translate-x-");
            const val = stripped.slice(isX ? 12 : 12); // "translate-x-" and "translate-y-" are both 12 chars
            // Percentage-based: translate-x-1/2 = 50% of own width
            const frac = parseFractionValue(val);
            if (frac !== null) {
                const pct = frac * 100 * (isNeg ? -1 : 1);
                if (isX) {
                    props.translateXPercent = pct;
                }
                else {
                    props.translateYPercent = pct;
                }
                continue;
            }
            // "full" = 100% of own dimension
            if (val === "full") {
                const pct = 100 * (isNeg ? -1 : 1);
                if (isX) {
                    props.translateXPercent = pct;
                }
                else {
                    props.translateYPercent = pct;
                }
                continue;
            }
            // Arbitrary pixel value: translate-x-[20px]
            const arb = parseArbitraryValue(val);
            if (arb !== null) {
                const px = arb * (isNeg ? -1 : 1);
                if (isX) {
                    props.translateX = (props.translateX ?? 0) + px;
                }
                else {
                    props.translateY = (props.translateY ?? 0) + px;
                }
                continue;
            }
            // Numeric spacing value: translate-x-4 = 16px
            const num = parseFloat(val);
            if (!isNaN(num)) {
                const px = num * 4 * (isNeg ? -1 : 1);
                if (isX) {
                    props.translateX = (props.translateX ?? 0) + px;
                }
                else {
                    props.translateY = (props.translateY ?? 0) + px;
                }
                continue;
            }
            continue;
        }
        // --- Other transform utilities (no Figma equivalent) ---
        if (cls.startsWith("scale-") ||
            cls.startsWith("-scale-") ||
            cls.startsWith("rotate-") ||
            cls.startsWith("-rotate-") ||
            cls.startsWith("skew-") ||
            cls.startsWith("-skew-") ||
            cls === "transform" ||
            cls === "transform-none" ||
            cls === "transform-gpu") {
            continue;
        }
        // --- Container ---
        if (cls === "container") {
            props.maxWidth = 1280; // approximate max-w-7xl
            props.layoutSizingHorizontal = "FILL";
            continue;
        }
        // --- Aspect ratio ---
        if (cls.startsWith("aspect-")) {
            if (cls === "aspect-square") {
                props.aspectRatio = 1;
            }
            else if (cls === "aspect-video") {
                props.aspectRatio = 9 / 16;
            }
            else if (cls !== "aspect-auto") {
                // aspect-[W/H]
                const arMatch = cls.match(/^aspect-\[(\d+)\/(\d+)\]$/);
                if (arMatch) {
                    const aw = parseInt(arMatch[1], 10);
                    const ah = parseInt(arMatch[2], 10);
                    if (aw > 0 && ah > 0) {
                        props.aspectRatio = ah / aw;
                    }
                }
            }
            continue;
        }
        // --- Text decoration ---
        if (cls === "underline") {
            props.textDecoration = "UNDERLINE";
            continue;
        }
        if (cls === "line-through") {
            props.textDecoration = "STRIKETHROUGH";
            continue;
        }
        if (cls === "no-underline") {
            props.textDecoration = "NONE";
            continue;
        }
        if (cls === "overline") {
            // No direct Figma text decoration mapping in our current model
            continue;
        }
        // --- Text transform ---
        if (cls === "uppercase") {
            props.textCase = "UPPER";
            continue;
        }
        if (cls === "lowercase") {
            props.textCase = "LOWER";
            continue;
        }
        if (cls === "capitalize") {
            props.textCase = "TITLE";
            continue;
        }
        if (cls === "normal-case") {
            props.textCase = "ORIGINAL";
            continue;
        }
        // --- Italic / not italic ---
        if (cls === "italic") {
            // Combine with existing fontStyle or set Italic
            if (props.fontStyle && props.fontStyle !== "Regular") {
                props.fontStyle = props.fontStyle + " Italic";
            }
            else {
                props.fontStyle = "Italic";
            }
            continue;
        }
        if (cls === "not-italic") {
            continue;
        }
        // Unrecognized class — skip silently
    }
    // Post-process: bg-clip-text moves background fills to textFills for gradient text
    if (bgClipText && props.fills && props.fills.length > 0) {
        props.textFills = props.fills;
        props.fills = [];
    }
    return props;
}
/**
 * Check if a text- class is a size class (not a color).
 */
function isTextSizeClass(cls) {
    // Arbitrary size: text-[14px], text-[1.5rem], etc.
    // But NOT arbitrary colors: text-[#FFD700], text-[rgb(...)]
    if (cls.startsWith("text-[")) {
        const bracketContent = cls.slice(6, -1).split("/")[0].trim();
        return !bracketContent.startsWith("#") && !bracketContent.startsWith("rgb");
    }
    const sizes = [
        "text-xs",
        "text-sm",
        "text-base",
        "text-lg",
        "text-xl",
        "text-2xl",
        "text-3xl",
        "text-4xl",
        "text-5xl",
        "text-6xl",
        "text-7xl",
        "text-8xl",
        "text-9xl",
        "text-left",
        "text-center",
        "text-right",
        "text-justify",
    ];
    return sizes.includes(cls);
}
/**
 * Merge inherited text fills from a parent into a child's properties.
 * Used so that `text-white` on a parent div applies to text children.
 * @deprecated Use mergeInheritedStyles instead.
 */
export function mergeInheritedTextFills(parentFills, childProps) {
    if (parentFills && !childProps.textFills) {
        return { ...childProps, textFills: parentFills };
    }
    return childProps;
}
/**
 * Build the inherited text styles object from parent inherited styles
 * and the current element's own resolved properties.
 * Child-defined values always win; undefined falls through to parent.
 */
export function buildInheritedStyles(parent, current) {
    return {
        textFills: current.textFills ?? parent.textFills,
        fontSize: current.fontSize ?? parent.fontSize,
        fontStyle: current.fontStyle ?? parent.fontStyle,
        textAlignHorizontal: current.textAlignHorizontal ?? parent.textAlignHorizontal,
        letterSpacing: current.letterSpacing ?? parent.letterSpacing,
        lineHeightPx: current.lineHeightPx ?? parent.lineHeightPx,
        lineHeightPercent: current.lineHeightPercent ?? parent.lineHeightPercent,
        textDecoration: current.textDecoration ?? parent.textDecoration,
        textCase: current.textCase ?? parent.textCase,
        varTextFill: current.varTextFill ?? parent.varTextFill,
    };
}
/**
 * Apply inherited text styles onto a child's properties.
 * Only fills in values that the child hasn't set explicitly.
 */
export function applyInheritedStyles(inherited, childProps) {
    const merged = { ...childProps };
    // Text color inheritance: only skip if the child explicitly defines its own textFills.
    // Background fills (props.fills) must NOT block text color inheritance — they are
    // for the element's background, not its text color.
    if (!merged.textFills && inherited.textFills) {
        merged.textFills = inherited.textFills;
    }
    if (merged.fontSize === undefined && inherited.fontSize !== undefined)
        merged.fontSize = inherited.fontSize;
    if (merged.fontStyle === undefined && inherited.fontStyle !== undefined)
        merged.fontStyle = inherited.fontStyle;
    if (merged.textAlignHorizontal === undefined &&
        inherited.textAlignHorizontal !== undefined)
        merged.textAlignHorizontal = inherited.textAlignHorizontal;
    if (merged.letterSpacing === undefined &&
        inherited.letterSpacing !== undefined)
        merged.letterSpacing = inherited.letterSpacing;
    if (merged.lineHeightPx === undefined && inherited.lineHeightPx !== undefined)
        merged.lineHeightPx = inherited.lineHeightPx;
    if (merged.lineHeightPercent === undefined &&
        inherited.lineHeightPercent !== undefined)
        merged.lineHeightPercent = inherited.lineHeightPercent;
    if (merged.textDecoration === undefined &&
        inherited.textDecoration !== undefined)
        merged.textDecoration = inherited.textDecoration;
    if (merged.textCase === undefined && inherited.textCase !== undefined)
        merged.textCase = inherited.textCase;
    if (merged.varTextFill === undefined && inherited.varTextFill !== undefined)
        merged.varTextFill = inherited.varTextFill;
    return merged;
}
