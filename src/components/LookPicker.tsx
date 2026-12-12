import type { CSSProperties } from "react";
import { HUES, LOOK_STYLES, STYLE_GROUPS, lookId, resolveLook } from "../layout/looks";
import { LookPreview } from "./LookPreview";

interface Props {
  /** Current look id. */
  value: string;
  onChange: (lookId: string) => void;
  /** The seat's own colour, used when the look has never been set. */
  seatColor: string;
}

/**
 * Colour(s) plus style, shared by the player detail panel and the new-game
 * editor so the two cannot drift apart.
 *
 * Two axes rather than one grid: the catalogue is unbounded now that colours
 * can come from a wheel, but a player only ever sees six presets, a wheel, and
 * eleven styles.
 */
/**
 * Let go of whichever colour input still holds focus before another one opens.
 * iOS keeps a colour input focused after its popover closes, and a second
 * colour input tapped while the first is still focused did not open (the
 * playtest's "secondary, then primary"). Blurring on pointerdown -- before the
 * click that opens the picker -- leaves the new input as the only candidate.
 */
function releaseOtherWheel(e: { currentTarget: HTMLInputElement }) {
  const active = document.activeElement;
  if (active instanceof HTMLInputElement && active !== e.currentTarget && active.type === "color")
    active.blur();
}

export function LookPicker({ value, onChange, seatColor }: Props) {
  const current = resolveLook(value, seatColor);
  const spec = current.colourSpec;
  const primary = spec[0];
  const secondary = spec[1];
  const style = current.styleId;
  const mix = current.mix;
  const styleDef = LOOK_STYLES.find((s) => s.id === style);
  // Every style except Solid paints something besides the base, so every one
  // of them has somewhere to put a second colour. The old gate counted DOM
  // layers, which is not the same question -- it hid the control on Fade and
  // Stripes, the two styles where two colours read most clearly.
  const supportsTwo = styleDef !== undefined && styleDef.id !== "solid";

  const emit = (colours: string[], styleId: string, m = mix) =>
    onChange(lookId(colours.filter(Boolean).join("~"), styleId, m));

  const setPrimary = (c: string) => emit([c, secondary ?? ""], style);
  // Adding a second colour starts it fully mixed; that is what picking a
  // colour is asking for, and the slider is right underneath to dial back.
  const setSecondary = (c: string | null) =>
    c ? emit([primary, c], style, 1) : emit([primary], style, 1);

  const swatchFor = (colour: string, styleId: string) =>
    resolveLook(lookId(colour, styleId), seatColor);

  // One element, not a fragment. The detail panel lays its sections out as a
  // two-column grid when rotated, and a fragment's children each become an
  // independent grid item -- which scattered the labels away from their rows
  // and pushed Counters off screen. A single wrapper keeps the picker's
  // internals its own business.
  return (
    <div className="picker">
      <p className="picker__label">Colour</p>
      <div className="huerow">
        {HUES.map((h) => (
          <button
            key={h.id}
            className={`huedot${primary === h.id ? " is-on" : ""}`}
            style={{ background: h.base }}
            onClick={() => setPrimary(h.id)}
            aria-label={h.name}
            aria-pressed={primary === h.id}
          />
        ))}
        <label
          className={`huedot huedot--wheel${primary.startsWith("#") ? " is-on" : ""}`}
          style={
            { background: current.base, "--wheel": current.base } as CSSProperties
          }
          title="Custom colour"
        >
          <input
            type="color"
            onPointerDown={releaseOtherWheel}
            value={current.base}
            onChange={(e) => setPrimary(e.target.value.toLowerCase())}
            aria-label="custom colour"
          />
        </label>
      </div>

      {supportsTwo && (
        <>
          <p className="picker__label">
            Second colour <em>optional</em>
          </p>
          <div className="huerow">
            <button
              className={`huedot huedot--none${!secondary ? " is-on" : ""}`}
              onClick={() => setSecondary(null)}
              aria-label="no second colour"
              aria-pressed={!secondary}
            >
              ✕
            </button>
            {HUES.map((h) => (
              <button
                key={h.id}
                className={`huedot${secondary === h.id ? " is-on" : ""}`}
                style={{ background: h.base }}
                onClick={() => setSecondary(h.id)}
                aria-label={`second colour ${h.name}`}
                aria-pressed={secondary === h.id}
              />
            ))}
            <label
              className={`huedot huedot--wheel${
                secondary?.startsWith("#") ? " is-on" : ""
              }`}
              style={{ background: secondary?.startsWith("#") ? secondary : "#555" }}
              title="Custom second colour"
            >
              <input
                type="color"
                onPointerDown={releaseOtherWheel}
                value={secondary?.startsWith("#") ? secondary : "#888888"}
                onChange={(e) => setSecondary(e.target.value.toLowerCase())}
                aria-label="custom second colour"
              />
            </label>
          </div>
        </>
      )}

      {secondary && (
        <>
          <p className="picker__label">Mix</p>
          <input
            className="slider slider--mix"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={mix}
            onChange={(e) => emit(spec, style, Number(e.target.value))}
            aria-label="second colour mix"
          />
          {/* Which colour is at which end, shown rather than described -- the
              app's own slider-scale pattern, with swatches for the labels. */}
          <div className="slider__scale mixscale">
            <LookPreview
              look={swatchFor(primary, "solid")}
              className="mixscale__dot"
            />
            <span>{Math.round(mix * 100)}%</span>
            <LookPreview
              look={swatchFor(secondary, "solid")}
              className="mixscale__dot"
            />
          </div>
        </>
      )}

      <p className="picker__label">Style</p>
      {STYLE_GROUPS.map((g) => (
        <div className="stylegroup" key={g.name}>
          <p className="stylegroup__label">{g.name}</p>
          <div className="stylerow">
            {g.ids.map((id) => LOOK_STYLES.find((s) => s.id === id)!).map((st) => (
              <button
                key={st.id}
                className={`stylechip${style === st.id ? " is-on" : ""}`}
                onClick={() => emit(spec, st.id)}
                aria-label={st.name}
                aria-pressed={style === st.id}
              >
                <LookPreview
                  look={swatchFor(spec.join("~"), st.id)}
                  className="stylechip__art"
                />
                {/* Named because Smoke and Lava are not tellable apart at this
                    size on a phone. */}
                <span className="stylechip__name">{st.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
