import { useEffect, useRef } from "react";
import "../tokens.css";
import { startEngine } from "../lib/engine";
import { S, SH } from "../lib/layout";
import { CursorGlyph } from "./Icons";
import { Layer } from "./Layer";
import s from "./Scene.module.css";

/** The 1920 × 1080 stage, scaled to fit inside the workspace: the lavender window under the mint one, the dust, the grain and the cursor. */
export function ShelfScene() {
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => (stage.current ? startEngine(stage.current) : undefined), []);
  return (
    <div className={s.view} data-shelf-root>
      <div className={s.stage} ref={stage}>
        <Layer tint="lav" part="layer-b" />
        <Layer tint="mint" part="layer-a" />
        <canvas className={s.dust} width={S} height={SH} data-part="dust" />
        <div className={s.grain} />
        <CursorGlyph className={s.cursor} />
      </div>
    </div>
  );
}

export { ShelfScene as Scene };
