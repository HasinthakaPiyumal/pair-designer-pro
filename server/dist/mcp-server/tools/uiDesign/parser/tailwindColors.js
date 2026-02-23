/**
 * Tailwind CSS default color palette mapped to Figma's 0–1 RGB float format.
 * Includes all standard shades (50–950) for each color family.
 */
function hex(r, g, b) {
    return { r: r / 255, g: g / 255, b: b / 255 };
}
export const TAILWIND_COLORS = {
    slate: {
        "50": hex(248, 250, 252),
        "100": hex(241, 245, 249),
        "200": hex(226, 232, 240),
        "300": hex(203, 213, 225),
        "400": hex(148, 163, 184),
        "500": hex(100, 116, 139),
        "600": hex(71, 85, 105),
        "700": hex(51, 65, 85),
        "800": hex(30, 41, 59),
        "900": hex(15, 23, 42),
        "950": hex(2, 6, 23),
    },
    gray: {
        "50": hex(249, 250, 251),
        "100": hex(243, 244, 246),
        "200": hex(229, 231, 235),
        "300": hex(209, 213, 219),
        "400": hex(156, 163, 175),
        "500": hex(107, 114, 128),
        "600": hex(75, 85, 99),
        "700": hex(55, 65, 81),
        "800": hex(31, 41, 55),
        "900": hex(17, 24, 39),
        "950": hex(3, 7, 18),
    },
    zinc: {
        "50": hex(250, 250, 250),
        "100": hex(244, 244, 245),
        "200": hex(228, 228, 231),
        "300": hex(212, 212, 216),
        "400": hex(161, 161, 170),
        "500": hex(113, 113, 122),
        "600": hex(82, 82, 91),
        "700": hex(63, 63, 70),
        "800": hex(39, 39, 42),
        "900": hex(24, 24, 27),
        "950": hex(9, 9, 11),
    },
    neutral: {
        "50": hex(250, 250, 250),
        "100": hex(245, 245, 245),
        "200": hex(229, 229, 229),
        "300": hex(212, 212, 212),
        "400": hex(163, 163, 163),
        "500": hex(115, 115, 115),
        "600": hex(82, 82, 82),
        "700": hex(64, 64, 64),
        "800": hex(38, 38, 38),
        "900": hex(23, 23, 23),
        "950": hex(10, 10, 10),
    },
    stone: {
        "50": hex(250, 250, 249),
        "100": hex(245, 245, 244),
        "200": hex(231, 229, 228),
        "300": hex(214, 211, 209),
        "400": hex(168, 162, 158),
        "500": hex(120, 113, 108),
        "600": hex(87, 83, 78),
        "700": hex(68, 64, 60),
        "800": hex(41, 37, 36),
        "900": hex(28, 25, 23),
        "950": hex(12, 10, 9),
    },
    red: {
        "50": hex(254, 242, 242),
        "100": hex(254, 226, 226),
        "200": hex(254, 202, 202),
        "300": hex(252, 165, 165),
        "400": hex(248, 113, 113),
        "500": hex(239, 68, 68),
        "600": hex(220, 38, 38),
        "700": hex(185, 28, 28),
        "800": hex(153, 27, 27),
        "900": hex(127, 29, 29),
        "950": hex(69, 10, 10),
    },
    orange: {
        "50": hex(255, 247, 237),
        "100": hex(255, 237, 213),
        "200": hex(254, 215, 170),
        "300": hex(253, 186, 116),
        "400": hex(251, 146, 60),
        "500": hex(249, 115, 22),
        "600": hex(234, 88, 12),
        "700": hex(194, 65, 12),
        "800": hex(154, 52, 18),
        "900": hex(124, 45, 18),
        "950": hex(67, 20, 7),
    },
    amber: {
        "50": hex(255, 251, 235),
        "100": hex(254, 243, 199),
        "200": hex(253, 230, 138),
        "300": hex(252, 211, 77),
        "400": hex(251, 191, 36),
        "500": hex(245, 158, 11),
        "600": hex(217, 119, 6),
        "700": hex(180, 83, 9),
        "800": hex(146, 64, 14),
        "900": hex(120, 53, 15),
        "950": hex(69, 26, 3),
    },
    yellow: {
        "50": hex(254, 252, 232),
        "100": hex(254, 249, 195),
        "200": hex(254, 240, 138),
        "300": hex(253, 224, 71),
        "400": hex(250, 204, 21),
        "500": hex(234, 179, 8),
        "600": hex(202, 138, 4),
        "700": hex(161, 98, 7),
        "800": hex(133, 77, 14),
        "900": hex(113, 63, 18),
        "950": hex(66, 32, 6),
    },
    lime: {
        "50": hex(247, 254, 231),
        "100": hex(236, 252, 203),
        "200": hex(217, 249, 157),
        "300": hex(190, 242, 100),
        "400": hex(163, 230, 53),
        "500": hex(132, 204, 22),
        "600": hex(101, 163, 13),
        "700": hex(77, 124, 15),
        "800": hex(63, 98, 18),
        "900": hex(54, 83, 20),
        "950": hex(26, 46, 5),
    },
    green: {
        "50": hex(240, 253, 244),
        "100": hex(220, 252, 231),
        "200": hex(187, 247, 208),
        "300": hex(134, 239, 172),
        "400": hex(74, 222, 128),
        "500": hex(34, 197, 94),
        "600": hex(22, 163, 74),
        "700": hex(21, 128, 61),
        "800": hex(22, 101, 52),
        "900": hex(20, 83, 45),
        "950": hex(5, 46, 22),
    },
    emerald: {
        "50": hex(236, 253, 245),
        "100": hex(209, 250, 229),
        "200": hex(167, 243, 208),
        "300": hex(110, 231, 183),
        "400": hex(52, 211, 153),
        "500": hex(16, 185, 129),
        "600": hex(5, 150, 105),
        "700": hex(4, 120, 87),
        "800": hex(6, 95, 70),
        "900": hex(6, 78, 59),
        "950": hex(2, 44, 34),
    },
    teal: {
        "50": hex(240, 253, 250),
        "100": hex(204, 251, 241),
        "200": hex(153, 246, 228),
        "300": hex(94, 234, 212),
        "400": hex(45, 212, 191),
        "500": hex(20, 184, 166),
        "600": hex(13, 148, 136),
        "700": hex(15, 118, 110),
        "800": hex(17, 94, 89),
        "900": hex(19, 78, 74),
        "950": hex(4, 47, 46),
    },
    cyan: {
        "50": hex(236, 254, 255),
        "100": hex(207, 250, 254),
        "200": hex(165, 243, 252),
        "300": hex(103, 232, 249),
        "400": hex(34, 211, 238),
        "500": hex(6, 182, 212),
        "600": hex(8, 145, 178),
        "700": hex(14, 116, 144),
        "800": hex(21, 94, 117),
        "900": hex(22, 78, 99),
        "950": hex(8, 51, 68),
    },
    sky: {
        "50": hex(240, 249, 255),
        "100": hex(224, 242, 254),
        "200": hex(186, 230, 253),
        "300": hex(125, 211, 252),
        "400": hex(56, 189, 248),
        "500": hex(14, 165, 233),
        "600": hex(2, 132, 199),
        "700": hex(3, 105, 161),
        "800": hex(7, 89, 133),
        "900": hex(12, 74, 110),
        "950": hex(8, 47, 73),
    },
    blue: {
        "50": hex(239, 246, 255),
        "100": hex(219, 234, 254),
        "200": hex(191, 219, 254),
        "300": hex(147, 197, 253),
        "400": hex(96, 165, 250),
        "500": hex(59, 130, 246),
        "600": hex(37, 99, 235),
        "700": hex(29, 78, 216),
        "800": hex(30, 64, 175),
        "900": hex(30, 58, 138),
        "950": hex(23, 37, 84),
    },
    indigo: {
        "50": hex(238, 242, 255),
        "100": hex(224, 231, 255),
        "200": hex(199, 210, 254),
        "300": hex(165, 180, 252),
        "400": hex(129, 140, 248),
        "500": hex(99, 102, 241),
        "600": hex(79, 70, 229),
        "700": hex(67, 56, 202),
        "800": hex(55, 48, 163),
        "900": hex(49, 46, 129),
        "950": hex(30, 27, 75),
    },
    violet: {
        "50": hex(245, 243, 255),
        "100": hex(237, 233, 254),
        "200": hex(221, 214, 254),
        "300": hex(196, 181, 253),
        "400": hex(167, 139, 250),
        "500": hex(139, 92, 246),
        "600": hex(124, 58, 237),
        "700": hex(109, 40, 217),
        "800": hex(91, 33, 182),
        "900": hex(76, 29, 149),
        "950": hex(46, 16, 101),
    },
    purple: {
        "50": hex(250, 245, 255),
        "100": hex(243, 232, 255),
        "200": hex(233, 213, 255),
        "300": hex(216, 180, 254),
        "400": hex(192, 132, 252),
        "500": hex(168, 85, 247),
        "600": hex(147, 51, 234),
        "700": hex(126, 34, 206),
        "800": hex(107, 33, 168),
        "900": hex(88, 28, 135),
        "950": hex(59, 7, 100),
    },
    fuchsia: {
        "50": hex(253, 244, 255),
        "100": hex(250, 232, 255),
        "200": hex(245, 208, 254),
        "300": hex(240, 171, 252),
        "400": hex(232, 121, 249),
        "500": hex(217, 70, 239),
        "600": hex(192, 38, 211),
        "700": hex(162, 28, 175),
        "800": hex(134, 25, 143),
        "900": hex(112, 26, 117),
        "950": hex(74, 4, 78),
    },
    pink: {
        "50": hex(253, 242, 248),
        "100": hex(252, 231, 243),
        "200": hex(251, 207, 232),
        "300": hex(249, 168, 212),
        "400": hex(244, 114, 182),
        "500": hex(236, 72, 153),
        "600": hex(219, 39, 119),
        "700": hex(190, 24, 93),
        "800": hex(157, 23, 77),
        "900": hex(131, 24, 67),
        "950": hex(80, 7, 36),
    },
    rose: {
        "50": hex(255, 241, 242),
        "100": hex(255, 228, 230),
        "200": hex(254, 205, 211),
        "300": hex(253, 164, 175),
        "400": hex(251, 113, 133),
        "500": hex(244, 63, 94),
        "600": hex(225, 29, 72),
        "700": hex(190, 18, 60),
        "800": hex(159, 18, 57),
        "900": hex(136, 19, 55),
        "950": hex(76, 5, 25),
    },
    white: {
        DEFAULT: hex(255, 255, 255),
    },
    black: {
        DEFAULT: hex(0, 0, 0),
    },
    transparent: {
        DEFAULT: { r: 0, g: 0, b: 0 },
    },
};
/**
 * Look up a Tailwind color by name and shade.
 * Supports: "blue-500", "white", "black", etc.
 */
export function lookupTailwindColor(colorStr) {
    // Strip opacity modifier: "blue-500/20" → "blue-500"
    const slashIdx = colorStr.indexOf("/");
    if (slashIdx !== -1) {
        colorStr = colorStr.substring(0, slashIdx);
    }
    // Handle special colors
    if (colorStr === "white")
        return TAILWIND_COLORS.white.DEFAULT;
    if (colorStr === "black")
        return TAILWIND_COLORS.black.DEFAULT;
    if (colorStr === "transparent")
        return null;
    // Handle arbitrary color values: [#hex] or [rgb(...)]
    if (colorStr.startsWith("[") && colorStr.endsWith("]")) {
        return parseRawColor(colorStr.slice(1, -1));
    }
    // Handle color-shade format, e.g., "blue-500"
    const lastDash = colorStr.lastIndexOf("-");
    if (lastDash === -1)
        return null;
    const colorName = colorStr.substring(0, lastDash);
    const shade = colorStr.substring(lastDash + 1);
    const palette = TAILWIND_COLORS[colorName];
    if (!palette)
        return null;
    return palette[shade] ?? null;
}
/**
 * Parse a raw CSS color string to FigmaColor.
 * Supports: #RGB, #RRGGBB, rgb(R,G,B), rgba(R,G,B,A).
 */
export function parseRawColor(raw) {
    const s = raw.trim();
    // Hex: #RGB or #RRGGBB
    if (s.startsWith("#")) {
        const hex = s.slice(1);
        if (hex.length === 3) {
            const r = parseInt(hex[0] + hex[0], 16);
            const g = parseInt(hex[1] + hex[1], 16);
            const b = parseInt(hex[2] + hex[2], 16);
            if (isNaN(r) || isNaN(g) || isNaN(b))
                return null;
            return { r: r / 255, g: g / 255, b: b / 255 };
        }
        if (hex.length === 6) {
            const r = parseInt(hex.slice(0, 2), 16);
            const g = parseInt(hex.slice(2, 4), 16);
            const b = parseInt(hex.slice(4, 6), 16);
            if (isNaN(r) || isNaN(g) || isNaN(b))
                return null;
            return { r: r / 255, g: g / 255, b: b / 255 };
        }
        return null;
    }
    // rgb(R, G, B) or rgba(R, G, B, A)
    const rgbMatch = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
    if (rgbMatch) {
        const r = parseInt(rgbMatch[1], 10);
        const g = parseInt(rgbMatch[2], 10);
        const b = parseInt(rgbMatch[3], 10);
        return { r: r / 255, g: g / 255, b: b / 255 };
    }
    return null;
}
/**
 * Extract the alpha/opacity modifier from a Tailwind color string.
 * e.g., "blue-500/20" → 0.2, "white/50" → 0.5, "blue-500" → 1
 */
export function extractAlphaModifier(colorStr) {
    const slashIdx = colorStr.indexOf("/");
    if (slashIdx === -1)
        return 1;
    const alphaPart = colorStr.substring(slashIdx + 1);
    // Handle arbitrary values like [50]
    const clean = alphaPart.replace(/[\[\]]/g, "");
    const num = parseInt(clean, 10);
    return isNaN(num) ? 1 : Math.min(num / 100, 1);
}
