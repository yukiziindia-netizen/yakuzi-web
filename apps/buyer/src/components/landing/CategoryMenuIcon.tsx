import type { CSSProperties, ReactNode } from 'react';

/**
 * The neon line icons beside each category in the menu drawer.
 *
 * Categories are created by admins and carry no icon of their own, so the icon
 * is picked from the category's name/slug. Anything unrecognised gets a neutral
 * box, so a new category never leaves a hole in the list.
 *
 * Every icon has two colour sets: the neon one glows on the dark drawer, and a
 * deeper one keeps the same hue readable on the light drawer. The switch and
 * the glow live in globals.css under `.menu-icon`.
 */

interface IconDef {
  match: RegExp;
  /** [on dark, on light] */
  color: [string, string];
  /** Second colour, for the two-tone icon. */
  accent?: [string, string];
  art: ReactNode;
}

const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const d = i % 2 ? r * 0.48 : r;
    return `${(cx + d * Math.cos(a)).toFixed(1)},${(cy + d * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

const solid = { fill: 'currentColor', stroke: 'none' } as const;
const tint = { fill: 'currentColor', fillOpacity: 0.07 } as const;

// Order matters: the first match wins, so the specific names sit above the
// broad ones ("Die-Cast Collectables" is die-cast, "Gaming Merch" is merch).
const ICONS: IconDef[] = [
  {
    match: /pre-?\s?order/,
    color: ['#b9c3ff', '#4a5bd4'],
    art: (
      <>
        <path d="M234 122V96q0-20-20-20H86q-20 0-20 20v110q0 20 20 20h58" />
        <path d="M66 115h156M108 52v38M192 52v38" />
        <circle cx="206" cy="188" r="47" />
        <path d="M206 162v28h18" />
      </>
    ),
  },
  {
    match: /merch|apparel|clothing/,
    color: ['#ffb3dd', '#c93b86'],
    art: (
      <>
        <path {...tint} d="M82 90h138q10 0 11 10l6 124q0 12-12 12H77q-12 0-12-12l6-124q1-10 11-10Z" />
        <path d="M111 112V80c0-58 79-58 79 0v32" />
        <polygon {...solid} points={star(151, 166, 32)} />
      </>
    ),
  },
  {
    match: /funko|\bpops?\b/,
    color: ['#ffe6b0', '#b9770e'],
    art: (
      <>
        <rect {...tint} x="47" y="57" width="208" height="138" rx="38" />
        <path d="M47 118h-5q-9 0-9 10v20q0 10 9 10h5M255 118h5q9 0 9 10v20q0 10-9 10h-5" />
        <circle {...solid} cx="93" cy="140" r="19" />
        <circle {...solid} cx="207" cy="140" r="19" />
        <path d="M116 199l-18 44h18l16-30h38l16 30h18l-18-44" />
      </>
    ),
  },
  {
    match: /die-?\s?cast|vehicle|\bcars?\b/,
    color: ['#ffbf40', '#b87400'],
    art: (
      <>
        <rect {...tint} x="35" y="195" width="145" height="47" rx="5" />
        <path d="M68 192v-28M112 154l34 39" />
        <circle cx="88" cy="146" r="25" />
        <path d="M99 123l52-48M115 144l50-49" />
        <circle cx="171" cy="70" r="21" />
        <path d="M192 64l42 9q20 6 19 24-2 16-18 18l-14-7 9-12-43-10" />
      </>
    ),
  },
  {
    match: /cosplay|\bprops?\b|costume/,
    color: ['#74e2f6', '#0e7f9c'],
    art: (
      <path
        fill="currentColor"
        fillOpacity={0.45}
        fillRule="evenodd"
        d="M40 94c30 28 76 18 110 38 34-20 80-10 110-38 4 66-20 112-66 113-24 0-32-19-44-19s-20 19-44 19c-46-1-70-47-66-113ZM74 145c18 26 42 28 58 16-16-20-38-23-58-16ZM226 145c-18 26-42 28-58 16 16-20 38-23 58-16Z"
      />
    ),
  },
  {
    match: /\bdiy\b|hobby|\bkits?\b|tools?/,
    color: ['#c4acff', '#6a3fd0'],
    art: (
      <>
        <path d="M60 50l30 8 24 32-4 12-12 11-26-12-14-28ZM110 102l18 19" />
        <path d="M159 168l19 17c-4 32 12 56 40 55l-14-25 11-17 18 2 15 20c6-30-14-54-42-54l-18-18" />
        <path {...tint} d="M58 204L166 100c-10-36 20-62 57-52l-28 28 5 20 20 3 26-28c10 38-20 70-56 60L88 232c-18 14-46-8-30-28Z" />
      </>
    ),
  },
  {
    match: /figur|statue|bust/,
    color: ['#93d6ff', '#1f78bd'],
    art: (
      <>
        <path d="M150 44c-32 0-48 22-46 54-7 6-5 22 5 26 6 22 24 36 41 36s35-14 41-36c10-4 12-20 5-26 2-32-14-54-46-54Z" />
        <path d="M110 104c2-14 6-22 14-30 12 10 20-2 28-6 10 8 18 4 26 8 8 8 11 16 12 28" />
        <path {...tint} d="M130 158v17l-32 10c-10 10-10 28 5 40v26h102v-26c15-12 15-30 5-40l-32-10v-17" />
        <path d="M103 222h102" />
      </>
    ),
  },
  {
    match: /trading|\btcg\b|\bcards?\b/,
    color: ['#ffa862', '#c4560c'],
    art: (
      <>
        <path d="M138 65L54 87q-13 4-10 16l30 116q4 13 17 10l45-14" />
        <g transform="rotate(17 190 143)">
          <rect {...tint} x="137" y="69" width="106" height="148" rx="15" />
          <polygon {...solid} points={star(190, 143, 30)} />
        </g>
      </>
    ),
  },
  {
    match: /gam(e|ing)|console/,
    color: ['#7fec8d', '#1f8f3a'],
    art: (
      <>
        <path {...tint} d="M98 71c20 8 84 8 104 0 24-4 36 12 41 34l18 85c4 32-30 38-44 14l-19-34h-96l-19 34c-14 24-48 18-44-14l18-85c5-22 17-38 41-34Z" />
        <path d="M103 104v36M85 122h36" />
        <g {...solid}>
          <circle cx="198" cy="103" r="7" />
          <circle cx="198" cy="139" r="7" />
          <circle cx="180" cy="121" r="7" />
          <circle cx="216" cy="121" r="7" />
        </g>
      </>
    ),
  },
  {
    match: /book|manga|comic|novel/,
    color: ['#c39bff', '#7a35d6'],
    art: (
      <>
        <path d="M48 88H35v126h92q13 12 26 0h93V88h-14" />
        <path d="M140 86C120 62 88 60 56 70v120c34-8 64-4 84 14 20-18 50-22 84-14V70c-32-10-64-8-84 16ZM140 86v116M166 148l14-14" />
      </>
    ),
  },
  {
    match: /collect/,
    color: ['#ffca52', '#b87a00'],
    accent: ['#ff5f5f', '#cc2b2b'],
    art: (
      <g strokeWidth={9}>
        <g style={{ color: 'var(--icon-accent)' }} stroke="currentColor">
          <path fill="currentColor" fillOpacity={0.2} d="M66 118c0-40 30-64 74-64s74 24 74 64l-58 38-16-10-16 10Z" />
          <path d="M84 42l8 34 32 28M196 42l-8 34-32 28" />
          <circle cx="140" cy="116" r="9" />
        </g>
        <path d="M66 126H56v40l16 14M214 126h10v40l-16 14" />
        <path
          fill="currentColor"
          fillOpacity={0.8}
          fillRule="evenodd"
          d="M66 128l8 66 36 50h60l36-50 8-66-56 38-18-8-18 8ZM82 153l36 17-8 10q-22 0-28-27ZM198 153l-36 17 8 10q22 0 28-27ZM118 208h44v26h-44ZM80 194l22 7 5 27ZM200 194l-22 7-5 27Z"
        />
      </g>
    ),
  },
];

const FALLBACK: IconDef = {
  match: /./,
  color: ['#c3a8ff', '#6a3fd0'],
  art: (
    <>
      <path {...tint} d="M150 46l92 46v104l-92 46-92-46V92Z" />
      <path d="M58 92l92 46 92-46M150 138v104" />
    </>
  ),
};

export default function CategoryMenuIcon({ name, slug }: { name?: string; slug?: string }) {
  // The name is tried on its own first: a slug can outlive a rename.
  const find = (text?: string) => (text ? ICONS.find((i) => i.match.test(text.toLowerCase())) : undefined);
  const icon = find(name) ?? find(slug) ?? FALLBACK;

  return (
    <svg
      viewBox="20 24 264 240"
      aria-hidden="true"
      className="menu-icon h-[29px] w-[32px] shrink-0"
      style={
        {
          '--icon-dark': icon.color[0],
          '--icon-light': icon.color[1],
          '--icon-accent-dark': icon.accent?.[0] ?? icon.color[0],
          '--icon-accent-light': icon.accent?.[1] ?? icon.color[1],
        } as CSSProperties
      }
      fill="none"
      stroke="currentColor"
      strokeWidth={13}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icon.art}
    </svg>
  );
}
