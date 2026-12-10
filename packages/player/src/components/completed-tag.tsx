import {
  anchorBoxStyle,
  anchorLookStyle,
  ensureInterlaceStyles,
} from "@interlacejs/core";
import React, { useEffect } from "react";
import { RADIUS, SPACE, TYPE } from "../tokens";

export interface CompletedTagProps {
  id: string;
  title: string;
  placement: { x: number; y: number; width: number; height: number };
}

/**
 * CompletedTag - visual indicator showing that content has been completed.
 * Displayed as a badge overlay on top of the video.
 */
export const CompletedTag: React.FC<CompletedTagProps> = ({
  id,
  title,
  placement,
}) => {
  // Brings the shared title clamp when hosts compose their own player.
  useEffect(() => ensureInterlaceStyles(), []);
  return (
    <div
      data-content-id={id}
      style={{
        position: "absolute",
        // Same fixed size and position as the hook's anchor.
        ...anchorBoxStyle(placement),
        boxSizing: "border-box",
        minHeight: 32,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        // Same look as an anchor, so it reads on any frame.
        ...anchorLookStyle(),
        fontSize: TYPE.xs,
        fontWeight: 700,
        borderRadius: `${RADIUS.sm}`,
        padding: `${SPACE[1]}px ${SPACE[2]}px`,
        textAlign: "center",
        zIndex: 4,
      }}
    >
      <span className="interlace-anchor-text">✓ {title}</span>
    </div>
  );
};
