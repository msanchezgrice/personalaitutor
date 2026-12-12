import React from "react";

/** The same folded-paper motif as the brand mark, drawn with flat print colours. */
export type PrintKind = "course" | "site" | "model" | "log" | "lab" | "search" | "translate" | "catalog" | "route" | "inspect" | "badge";

export function StudioPrint({ kind }: { kind: PrintKind }) {
  const ink = "#162ba5", blue = "#2245e8", light = "#aebeff", sun = "#ffbd17";
  return (
    <svg viewBox="0 0 240 156" fill="none" focusable="false" aria-hidden="true" data-print={kind}>
      <circle cx={kind === "course" ? 171 : 154} cy="59" r="54" fill={sun} />
      {kind === "course" && (
        <g transform="translate(13 26) rotate(-10 102 64)">
          <path d="M6 63 89 13l119 29-79 59z" fill={ink} />
          <path d="m6 63 123 38v17L6 80z" fill={light} />
          <path d="m129 101 79-59v16l-79 60z" fill={ink} />
          <path d="M6 55 89 5l119 29-79 59z" fill="white" stroke={ink} strokeWidth="1.5" />
          <path d="M6 55C43 29 64 17 91 2c14-3 47 2 65 15L70 73C50 58 23 52 6 55Z" fill="white" stroke={ink} strokeWidth="2" />
          <path d="m70 73 86-56c22-8 43-1 53 9l-80 62C112 69 90 64 70 73Z" fill="#e5ecff" stroke={ink} strokeWidth="2" />
          <path d="m54 43 48-30M66 47l49-31m-38 36 50-32m-16 39 47-32m-35 36 48-34" stroke={blue} strokeWidth="3" />
          <path d="M81 65 68 75l31 30 2-12 16 2-20-21z" fill={sun} />
        </g>
      )}
      {kind === "route" && (
        <g transform="translate(-3 -3) rotate(-7 121 85)" strokeLinejoin="round">
          <path d="m24 51 68-22 64 25 63-21v95l-63 22-64-25-68 22Z" fill={ink}/>
          <path d="m16 39 68-22 64 25 63-21v95l-63 22-64-25-68 22Z" fill="white" stroke={ink} strokeWidth="2"/>
          <path d="m84 17 64 25v96l-64-25Z" fill={light} stroke={ink} strokeWidth="2"/>
          <path d="m37 111 45-56 31 38 28-17 40 10" stroke={blue} strokeWidth="6" strokeDasharray="10 5"/>
          <circle cx="39" cy="111" r="9" fill={blue} stroke={ink} strokeWidth="2"/>
          <path d="M154 44a25 25 0 0 1 50 0c0 12-19 36-25 43-8-9-25-32-25-43Z" fill={blue} stroke={ink} strokeWidth="2"/>
          <circle cx="179" cy="44" r="10" fill={sun}/>
        </g>
      )}
      {kind === "catalog" && (
        <g transform="translate(10 -2) rotate(-6 120 82)" stroke={ink} strokeWidth="2" strokeLinejoin="round">
          <path d="M25 34h56l16 15h97v88H25z" fill={ink}/>
          {[0,1,2].map(i=><path key={i} d={`M${35-i*5} ${22+i*19}h146v72H${35-i*5}Z`} fill={i===0?"white":i===1?light:"#f7f9ff"}/>)}
          <path d="M25 137 11 66h78l12 14h77l16 57Z" fill={blue}/>
          <path d="M79 100h44l3 15H82Z" fill="white"/>
          <path d="M114 30h52M55 49h75M114 68h47" stroke={blue} strokeWidth="5"/>
        </g>
      )}
      {kind === "search" && (
        <g transform="rotate(-8 117 85)">
          <path d="M22 49h145v83H22z" fill={light} stroke={ink} strokeWidth="2"/>
          <path d="M16 43h145v83H16z" fill="white" stroke={ink} strokeWidth="2"/>
          <path d="M31 64h62m-62 17h64m-64 17h41" stroke={blue} strokeWidth="6"/>
          <path d="m155 99 38 38" stroke={ink} strokeWidth="18" strokeLinecap="round"/>
          <path d="m163 100 38 38" stroke={blue} strokeWidth="15" strokeLinecap="round"/>
          <circle cx="135" cy="75" r="47" fill={blue} stroke={ink} strokeWidth="3"/>
          <circle cx="135" cy="75" r="36" fill="white" stroke={ink} strokeWidth="2"/>
          <path d="m117 75 14 12 22-28" stroke={blue} strokeWidth="8"/>
        </g>
      )}
      {kind === "translate" && (
        <g transform="rotate(-10 108 82)" strokeLinejoin="round">
          <path d="M31 34h126v55H79L60 106V89H31Z" fill={ink} stroke={ink} strokeWidth="2"/>
          <path d="M22 23h126v55H70L51 95V78H22Z" fill="white" stroke={ink} strokeWidth="2"/>
          <path d="M40 43h85M40 57h58" stroke={blue} strokeWidth="6"/>
          <path d="M84 72h120v53h-16v18l-25-18H84Z" fill={blue} stroke={ink} strokeWidth="2"/>
          <path d="M102 91h61m-61 15h84" stroke="white" strokeWidth="6"/>
        </g>
      )}
      {kind === "badge" && (
        <g transform="rotate(9 118 85)" stroke={ink} strokeWidth="2">
          <path d="m89 69-27 74 23-5 15 14 19-72m22-11 28 74-23-5-15 14-19-72" fill={blue}/>
          <circle cx="115" cy="61" r="51" fill={ink}/>
          <circle cx="110" cy="57" r="51" fill="white"/>
          <circle cx="110" cy="57" r="40" fill={light}/>
          <path d="m87 56 17 18 30-35" stroke={blue} strokeWidth="10"/>
        </g>
      )}
      {kind === "inspect" && (
        <g transform="rotate(-7 118 80)">
          <path d="M48 30h119v112H48Z" fill={ink}/>
          <path d="M39 20h119v112H39Z" fill="white" stroke={ink} strokeWidth="2"/>
          <path d="M55 42h54m-54 24h82m-82 20h75m-75 20h35" stroke={light} strokeWidth="7"/>
          <path d="M55 42h54" stroke={blue} strokeWidth="7"/>
          <path d="M55 66h67" stroke={sun} strokeWidth="12"/>
          <path d="m170 98 32 34" stroke={ink} strokeWidth="14" strokeLinecap="round"/>
          <circle cx="151" cy="75" r="40" fill={blue} stroke={ink} strokeWidth="2"/>
          <circle cx="151" cy="75" r="30" fill="white" stroke={ink} strokeWidth="2"/>
          <path d="M129 67h42" stroke={sun} strokeWidth="12"/>
          <path d="M129 84h28" stroke={ink} strokeWidth="6"/>
        </g>
      )}
      {kind === "site" && (
        <g transform="rotate(-8 120 81)">
          <rect x="44" y="40" width="160" height="104" rx="7" fill={ink} />
          <rect x="36" y="32" width="160" height="104" rx="7" fill="white" stroke={ink} strokeWidth="2" />
          <path d="M37 50h158" stroke={ink} strokeWidth="2" />
          <path d="M49 41h24" stroke={blue} strokeDasharray="4 4" strokeWidth="4" />
          <path d="M50 69h53m-53 10h44" stroke={ink} strokeWidth="5" />
          <path d="M50 109h34" stroke={blue} strokeWidth="12" />
          <path fill={light} d="M116 64h64v54h-64z" />
          <circle cx="157" cy="82" r="14" fill={sun} />
          <path d="m116 100 23-12 41 17v13h-64z" fill={blue} />
        </g>
      )}
      {kind === "model" && (
        <g transform="rotate(-8 120 84)">
          <path d="M53 45h153v75h-21v20l-27-20H53z" fill={ink} />
          <path d="M32 28h149v82H82l-23 20v-20H32z" fill="white" stroke={ink} strokeWidth="2" />
          {[12,22,36,19,42,54,31,45,24,36,20,10].map((h, i) => <path key={i} d={`M${52 + 10*i} ${68-h/2}v${h}`} stroke={blue} strokeWidth="5" />)}
        </g>
      )}
      {kind === "log" && (
        <g transform="rotate(-10 120 80)">
          <path d="M48 39h121v101H48z" fill={blue} />
          <path d="M59 26h119v105H59z" fill="white" stroke={ink} strokeWidth="2" />
          <path d="M76 50h57" stroke={blue} strokeWidth="7" />
          <path d="M76 68h81m-81 12h81m-81 12h55m-55 12h69" stroke={light} strokeWidth="4" />
          <path d="m157 109 46-66 11 8-45 66-13 7z" fill={ink} />
          <path d="m157 109 12 8-13 7z" fill={sun} />
        </g>
      )}
      {kind === "lab" && (
        <g stroke={ink} strokeWidth="2" strokeLinejoin="round">
          {[0,1,2].map(i => <path key={i} d={`M35 ${103-i*29}l85-33 85 33-85 37z`} fill={[ink, light, "white"][i]} />)}
          <path d="m84 43 37-14 37 14-37 17z" fill={blue} />
        </g>
      )}
    </svg>
  );
}
