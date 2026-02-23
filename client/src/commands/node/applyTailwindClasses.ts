/// <reference types="@figma/plugin-typings" />

import { applyNodeUpdates } from "./utils";

/**
 * Convert gradient direction string to Figma gradientTransform matrix.
 * Mirrors the version in createFromJson so the same direction strings work here.
 */
function directionToGradientTransform(direction?: string): Transform {
  const transforms: Record<string, Transform> = {
    "to-r": [
      [1, 0, 0],
      [0, 1, 0],
    ],
    "to-l": [
      [-1, 0, 1],
      [0, 1, 0],
    ],
    "to-b": [
      [0, 1, 0],
      [-1, 0, 1],
    ],
    "to-t": [
      [0, -1, 1],
      [1, 0, 0],
    ],
    "to-br": [
      [0.7071, 0.7071, 0],
      [-0.7071, 0.7071, 0],
    ],
    "to-bl": [
      [-0.7071, 0.7071, 1],
      [-0.7071, -0.7071, 1],
    ],
    "to-tr": [
      [0.7071, -0.7071, 0],
      [0.7071, 0.7071, 0],
    ],
    "to-tl": [
      [-0.7071, -0.7071, 1],
      [0.7071, -0.7071, 0],
    ],
  };
  return transforms[direction ?? "to-r"] ?? transforms["to-r"];
}

/**
 * Convert our parser FigmaFill descriptors to Figma Paint[].
 */
function convertFills(fills: Array<Record<string, unknown>>): Paint[] {
  return fills.map((f) => {
    if (f.type === "GRADIENT_LINEAR") {
      const stops = (f.gradientStops as Array<Record<string, unknown>>) ?? [];
      const gradientStops: ColorStop[] = stops.map((s) => {
        const c = s.color as { r: number; g: number; b: number; a: number };
        return {
          color: { r: c.r, g: c.g, b: c.b, a: c.a ?? 1 },
          position: (s.position as number) ?? 0,
        };
      });
      if (gradientStops.length < 2) {
        gradientStops.push(
          gradientStops.length === 0
            ? { color: { r: 0, g: 0, b: 0, a: 1 }, position: 0 }
            : { color: gradientStops[0].color, position: 1 },
        );
        if (gradientStops.length < 2) {
          gradientStops.push({
            color: { r: 1, g: 1, b: 1, a: 1 },
            position: 1,
          });
        }
      }
      gradientStops.sort((a, b) => a.position - b.position);
      return {
        type: "GRADIENT_LINEAR",
        gradientTransform: directionToGradientTransform(
          f.gradientDirection as string,
        ),
        gradientStops,
      } as GradientPaint;
    }
    // SOLID fill
    return f as unknown as SolidPaint;
  });
}

/**
 * Convert our parser FigmaEffect descriptors into Figma Effect[].
 */
function convertEffects(effects: Array<Record<string, unknown>>): Effect[] {
  return effects.map((e) => {
    const type = e.type as
      | "DROP_SHADOW"
      | "INNER_SHADOW"
      | "LAYER_BLUR"
      | "BACKGROUND_BLUR";

    if (type === "LAYER_BLUR" || type === "BACKGROUND_BLUR") {
      return {
        type,
        radius: (e.radius as number) ?? 4,
        visible: (e.visible as boolean) ?? true,
      } as BlurEffect;
    }

    // DROP_SHADOW / INNER_SHADOW
    const c = (e.color as { r: number; g: number; b: number; a: number }) ?? {
      r: 0,
      g: 0,
      b: 0,
      a: 0.25,
    };
    return {
      type,
      color: { r: c.r, g: c.g, b: c.b, a: c.a ?? 0.25 },
      offset: (e.offset as { x: number; y: number }) ?? { x: 0, y: 4 },
      radius: (e.radius as number) ?? 8,
      spread: (e.spread as number) ?? 0,
      visible: (e.visible as boolean) ?? true,
      blendMode: "NORMAL" as BlendMode,
    } as DropShadowEffect;
  });
}

/**
 * Apply pre-parsed FigmaProperties (produced by mapTailwindClasses on the server)
 * to an existing Figma node.
 *
 * This command is invoked by the `apply_tailwind_classes` MCP tool.
 */
export async function applyTailwindClasses(
  params: Record<string, unknown>,
): Promise<unknown> {
  const nodeId = params.nodeId as string;
  if (!nodeId) {
    return { success: false, error: "Missing required parameter: nodeId" };
  }

  const node = await figma.getNodeByIdAsync(nodeId);
  if (!node) {
    return { success: false, error: `Node not found: ${nodeId}` };
  }

  if (!("visible" in node)) {
    return { success: false, error: `Node ${nodeId} is not a SceneNode` };
  }

  const figmaProps = params.figmaProps as Record<string, unknown>;
  if (!figmaProps || typeof figmaProps !== "object") {
    return { success: false, error: "Missing or invalid figmaProps" };
  }

  try {
    // Convert fills/effects to proper Figma formats before delegating to applyNodeUpdates
    const normalized: Record<string, unknown> = { ...figmaProps };

    if (Array.isArray(normalized.fills) && normalized.fills.length > 0) {
      normalized.fills = convertFills(
        normalized.fills as Array<Record<string, unknown>>,
      );
    }

    // Text nodes: textFills come under `fills` but in the descriptor they can be in textFills.
    // When the node IS a text node, treat textFills as fills too.
    if (
      node.type === "TEXT" &&
      !normalized.fills &&
      Array.isArray(normalized.textFills) &&
      normalized.textFills.length > 0
    ) {
      normalized.fills = convertFills(
        normalized.textFills as Array<Record<string, unknown>>,
      );
    }

    if (Array.isArray(normalized.effects) && normalized.effects.length > 0) {
      normalized.effects = convertEffects(
        normalized.effects as Array<Record<string, unknown>>,
      );
    }

    // Handle lineHeightPx → lineHeight for applyNodeUpdates
    if (normalized.lineHeightPx !== undefined) {
      normalized.lineHeight = normalized.lineHeightPx;
      delete normalized.lineHeightPx;
    }

    // Remove parser-only fields
    delete normalized.textFills;
    delete normalized.rightOffset;
    delete normalized.bottomOffset;
    delete normalized.layoutPositioning;
    delete normalized.gridColumns;
    delete normalized.gridColumnSpan;
    delete normalized.marginTop;
    delete normalized.marginBottom;
    delete normalized.marginLeft;
    delete normalized.marginRight;
    delete normalized.dashPattern;
    delete normalized.strokeTopWeight;
    delete normalized.strokeRightWeight;
    delete normalized.strokeBottomWeight;
    delete normalized.strokeLeftWeight;

    const applied = await applyNodeUpdates(node as SceneNode, normalized);

    return {
      success: true,
      nodeId: node.id,
      name: node.name,
      type: node.type,
      classes: params.rawClasses,
      applied,
    };
  } catch (err: unknown) {
    return {
      success: false,
      nodeId,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
