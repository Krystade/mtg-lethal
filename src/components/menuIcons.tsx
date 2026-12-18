// One hand-drawn 24px outline set (1.8 stroke, round joins), the centre
// menu's only icons. Original paths from the approved mockup.
const dot = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="1.25" fill="currentColor" stroke="none"/>`;

const ICONS = {
  pass: '<path d="M5.5 5.5 15 12l-9.5 6.5z"/><path d="M18.5 5.5v13"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  play: '<path d="M7.5 5.5 18 12l-10.5 6.5z"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4.5v4.5h4.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  crown: '<path d="M4 8.5 8 12l4-6 4 6 4-3.5-1.6 9.5H5.6z"/>',
  shuffle:
    '<path d="M4 7h2.8c1.8 0 2.9.8 3.9 2.4l2.6 4.2c1 1.6 2.1 2.4 3.9 2.4H20"/><path d="M4 17h2.8c1.3 0 2.2-.4 3-1.2M13.2 8.2c.8-.8 1.7-1.2 3-1.2H20"/><path d="M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>',
  dice:
    '<rect x="4.5" y="4.5" width="15" height="15" rx="3.5"/>' +
    dot(9, 9) + dot(15, 9) + dot(12, 12) + dot(9, 15) + dot(15, 15),
  game:
    '<rect x="3" y="7.5" width="18" height="10" rx="5"/><path d="M7.5 12.5h3.5M9.25 10.75v3.5"/>' +
    dot(15.5, 11.3) + dot(17.3, 13.6),
  log: '<path d="M9.5 7h10M9.5 12h10M9.5 17h10"/>' + dot(5.5, 7) + dot(5.5, 12) + dot(5.5, 17),
  layout:
    '<rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.6"/><rect x="13" y="4.5" width="6.5" height="6.5" rx="1.6"/><rect x="4.5" y="13" width="6.5" height="6.5" rx="1.6"/><rect x="13" y="13" width="6.5" height="6.5" rx="1.6"/>',
  settings:
    '<path d="M4.5 8h9M17.5 8h2M4.5 16h2M10.5 16h9"/><circle cx="15.5" cy="8" r="2"/><circle cx="8.5" cy="16" r="2"/>',
  heart:
    '<path d="M12 19.5s-7.5-4.6-7.5-10.1A4.1 4.1 0 0 1 12 7a4.1 4.1 0 0 1 7.5 2.4c0 5.5-7.5 10.1-7.5 10.1z"/>',
  newgame: '<rect x="4.5" y="4.5" width="15" height="15" rx="4"/><path d="M12 8.75v6.5M8.75 12h6.5"/>',
  recap: '<path d="M5 19.5V11M10 19.5V5M15 19.5v-6M20 19.5V8.5"/>',
  back: '<path d="M14.5 6 8.5 12l6 6"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke-width="2.4"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="micon"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      // Static strings above, never user data.
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}
