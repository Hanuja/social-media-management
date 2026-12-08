import { motion } from 'framer-motion'

export default function LoginIllustration() {
  return (
    <div className="relative mx-auto w-full max-w-[380px] select-none">
      {/* Subtle ambient light behind desk */}
      <div className="pointer-events-none absolute inset-x-8 bottom-6 top-8 rounded-full bg-light/20 blur-2xl" />

      <svg
        viewBox="0 0 440 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative z-10 h-auto w-full drop-shadow-lg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="deskTop" x1="60" y1="200" x2="380" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-light)" />
            <stop offset="100%" stopColor="var(--color-primary)" />
          </linearGradient>
          <linearGradient id="deskLeg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-light)" />
            <stop offset="100%" stopColor="var(--color-primary)" />
          </linearGradient>
          <linearGradient id="screenBg" x1="145" y1="78" x2="295" y2="188" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-surface)" />
            <stop offset="100%" stopColor="var(--color-hover)" />
          </linearGradient>
          <linearGradient id="sweaterGrad" x1="250" y1="138" x2="345" y2="210" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-surface)" />
            <stop offset="100%" stopColor="var(--color-active)" />
          </linearGradient>
          <linearGradient id="laptopShell" x1="100" y1="142" x2="175" y2="195" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--color-secondary)" />
            <stop offset="100%" stopColor="var(--color-primary)" />
          </linearGradient>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-primary)" stopOpacity="0.65" />
            <stop offset="100%" stopColor="var(--color-primary)" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        {/* Floor shadow */}
        <ellipse cx="225" cy="292" rx="165" ry="12" fill="var(--color-ink-1)" fillOpacity="0.10" />

        {/* Potted plant (left) */}
        <g>
          {/* Stand */}
          <path d="M72 252 V288 M98 252 V288 M85 258 V290" stroke="var(--color-primary)" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M68 272 H102" stroke="var(--color-primary)" strokeWidth="3.5" strokeLinecap="round" />
          {/* Pot */}
          <path d="M68 242 H102 L97 270 C96.5 273 94 275 91 275 H79 C76 275 73.5 273 73 270 L68 242 Z" fill="var(--color-active)" />
          <rect x="66" y="238" width="38" height="6" rx="3" fill="var(--color-surface)" />
          {/* Leaves */}
          <path d="M85 239 C72 224 62 214 66 202 C75 206 83 220 85 239 Z" fill="var(--color-secondary)" />
          <path d="M85 239 C98 224 108 212 103 200 C94 205 87 220 85 239 Z" fill="var(--color-light)" />
          <path d="M85 239 C80 218 81 196 86 190 C91 196 90 218 85 239 Z" fill="var(--color-primary)" />
        </g>

        {/* Desk legs */}
        <rect x="115" y="206" width="12" height="82" rx="5" fill="url(#deskLeg)" />
        <rect x="305" y="206" width="12" height="82" rx="5" fill="url(#deskLeg)" />
        <rect x="108" y="282" width="26" height="6" rx="3" fill="var(--color-primary)" />
        <rect x="298" y="282" width="26" height="6" rx="3" fill="var(--color-primary)" />

        {/* Desk body / drawer */}
        <rect x="122" y="204" width="190" height="16" rx="4" fill="var(--color-active)" />

        {/* Desk surface */}
        <rect x="82" y="194" width="268" height="14" rx="7" fill="url(#deskTop)" />

        {/* Desktop monitor stand & screen */}
        <path d="M204 194 L210 174 H230 L236 194 H204 Z" fill="var(--color-primary)" />
        <rect x="192" y="191" width="56" height="4" rx="2" fill="var(--color-light)" />
        <rect x="142" y="84" width="156" height="98" rx="12" fill="var(--color-primary)" stroke="var(--color-light)" strokeWidth="2.5" />
        <rect x="148" y="90" width="144" height="84" rx="8" fill="url(#screenBg)" />

        {/* Monitor dashboard charts */}
        {/* Bar chart */}
        <rect x="160" y="114" width="8" height="18" rx="3" fill="var(--color-secondary)" />
        <rect x="172" y="106" width="8" height="26" rx="3" fill="var(--color-light)" />
        <rect x="184" y="100" width="8" height="32" rx="3" fill="var(--color-primary)" />
        <rect x="196" y="108" width="8" height="24" rx="3" fill="var(--color-secondary)" />
        {/* Donut chart top-right */}
        <circle cx="256" cy="116" r="15" stroke="var(--color-line)" strokeWidth="6" />
        <circle cx="256" cy="116" r="15" stroke="var(--color-ink-1)" strokeWidth="6" strokeDasharray="44 95" strokeLinecap="round" />
        <circle cx="256" cy="116" r="15" stroke="var(--color-light)" strokeWidth="6" strokeDasharray="24 95" strokeDashoffset="-46" strokeLinecap="round" />
        {/* Donut chart bottom-left */}
        <circle cx="178" cy="152" r="13" stroke="var(--color-line)" strokeWidth="5.5" />
        <circle cx="178" cy="152" r="13" stroke="var(--color-secondary)" strokeWidth="5.5" strokeDasharray="50 85" strokeLinecap="round" />
        {/* Area chart bottom-right */}
        <path d="M214 164 C226 164 232 146 244 148 C256 150 264 136 278 134 L278 164 Z" fill="url(#areaFill)" />
        <path d="M214 164 C226 164 232 146 244 148 C256 150 264 136 278 134" stroke="var(--color-light)" strokeWidth="2.5" strokeLinecap="round" />

        {/* Red/coral laptop on stand (left of monitor) */}
        <g>
          <path d="M126 194 L138 180 M162 194 L152 180" stroke="var(--color-ink-2)" strokeWidth="3" strokeLinecap="round" />
          <path d="M108 184 L168 188 L174 193 L114 190 Z" fill="var(--color-primary)" />
          <path d="M102 142 L158 144 C161 144 163 146 163 149 L167 186 L108 184 L100 146 C99.5 143.5 100.5 142 102 142 Z" fill="url(#laptopShell)" />
          <circle cx="133" cy="164" r="4.5" fill="var(--color-hover)" />
        </g>

        {/* Keyboard on desk */}
        <rect x="195" y="190" width="44" height="4" rx="2" fill="var(--color-active)" />

        {/* Swivel Chair */}
        <g>
          {/* Chair base */}
          <rect x="294" y="232" width="8" height="34" rx="3" fill="var(--color-light)" />
          <path d="M298 264 L268 278 M298 264 L328 278 M298 264 V280" stroke="var(--color-line)" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="266" cy="281" r="4.5" fill="var(--color-primary)" />
          <circle cx="298" cy="283" r="4.5" fill="var(--color-primary)" />
          <circle cx="330" cy="281" r="4.5" fill="var(--color-primary)" />
          {/* Seat */}
          <rect x="262" y="222" width="72" height="12" rx="6" fill="var(--color-active)" />
          {/* Backrest */}
          <rect x="308" y="156" width="24" height="58" rx="11" fill="var(--color-active)" />
        </g>

        {/* Character sitting and waving */}
        <g>
          {/* Legs & shoes */}
          <path d="M272 204 C254 204 248 214 248 232 L248 266" stroke="var(--color-primary)" strokeWidth="18" strokeLinecap="round" />
          <path d="M298 206 C284 208 280 220 280 236 L280 268" stroke="var(--color-primary)" strokeWidth="18" strokeLinecap="round" />
          {/* Sneakers */}
          <path d="M232 268 C232 261 240 258 250 258 H256 C259 258 261 261 261 265 V273 H234 C232.5 273 232 271 232 268 Z" fill="var(--color-surface)" />
          <path d="M232 268 C232 264 236 261 242 261 L245 273 H234 C232.5 273 232 271 232 268 Z" fill="var(--color-secondary)" />
          <rect x="232" y="271" width="29" height="3.5" rx="1.5" fill="var(--color-light)" />

          <path d="M266 270 C266 263 274 260 284 260 H290 C293 260 295 263 295 267 V275 H268 C266.5 275 266 273 266 270 Z" fill="var(--color-surface)" />
          <path d="M266 270 C266 266 270 263 276 263 L279 275 H268 C266.5 275 266 273 266 270 Z" fill="var(--color-secondary)" />
          <rect x="266" y="273" width="29" height="3.5" rx="1.5" fill="var(--color-light)" />

          {/* Torso (White turtleneck) */}
          <rect x="264" y="146" width="52" height="60" rx="22" fill="url(#sweaterGrad)" />
          <rect x="281" y="138" width="18" height="14" rx="6" fill="var(--color-background)" />

          {/* Right arm resting on desk */}
          <path d="M268 156 C254 166 244 182 224 186" stroke="var(--color-surface)" strokeWidth="14" strokeLinecap="round" />
          <circle cx="220" cy="187" r="6.5" fill="var(--color-active)" />

          {/* Left arm waving */}
          <motion.g
            animate={{ rotate: [0, 6, -4, 0] }}
            transition={{ repeat: Infinity, duration: 3.6, ease: 'easeInOut' }}
            style={{ originX: '312px', originY: '158px' }}
          >
            <path d="M312 158 C328 158 338 148 338 132" stroke="var(--color-surface)" strokeWidth="14" strokeLinecap="round" />
            {/* Waving hand */}
            <circle cx="338" cy="126" r="7.5" fill="var(--color-active)" />
            <path d="M333 122 V114 M337 120 V111 M341 121 V113 M344 123 L347 117" stroke="var(--color-active)" strokeWidth="2.8" strokeLinecap="round" />
          </motion.g>

          {/* Head */}
          <circle cx="290" cy="116" r="20" fill="var(--color-active)" />
          {/* Ears */}
          <circle cx="269" cy="118" r="4" fill="var(--color-light)" />
          <circle cx="311" cy="118" r="4" fill="var(--color-light)" />
          {/* Hair */}
          <path d="M270 113 C270 98 281 91 293 92 C304 93 312 100 310 112 C305 104 297 103 289 105 C280 107 275 110 270 113 Z" fill="var(--color-ink-1)" />
          <circle cx="296" cy="96" r="8" fill="var(--color-ink-1)" />
          {/* Glasses */}
          <circle cx="282" cy="117" r="6.5" stroke="var(--color-ink-1)" strokeWidth="2" fill="var(--color-surface)" fillOpacity="0.18" />
          <circle cx="298" cy="117" r="6.5" stroke="var(--color-ink-1)" strokeWidth="2" fill="var(--color-surface)" fillOpacity="0.18" />
          <path d="M288.5 117 H291.5" stroke="var(--color-ink-1)" strokeWidth="2" />
          {/* Eyes & smile */}
          <circle cx="282" cy="117" r="1.7" fill="var(--color-ink-1)" />
          <circle cx="298" cy="117" r="1.7" fill="var(--color-ink-1)" />
          <path d="M285 126 C287 128.5 293 128.5 295 126" stroke="var(--color-ink-1)" strokeWidth="2" strokeLinecap="round" />
        </g>

        {/* Floating Analytics Cards */}
        <motion.g
          animate={{ y: [0, -5, 0] }}
          transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
        >
          <rect x="114" y="54" width="52" height="36" rx="9" fill="var(--color-surface)" />
          <path d="M132 90 L138 97 L144 90 Z" fill="var(--color-surface)" />
          <circle cx="164" cy="57" r="5" fill="var(--color-secondary)" />
          <rect x="124" y="72" width="6" height="10" rx="2" fill="var(--color-secondary)" />
          <rect x="133" y="66" width="6" height="16" rx="2" fill="var(--color-light)" />
          <rect x="142" y="62" width="6" height="20" rx="2" fill="var(--color-primary)" />
          <rect x="151" y="68" width="6" height="14" rx="2" fill="var(--color-secondary)" />
        </motion.g>

        <motion.g
          animate={{ y: [0, 5, 0] }}
          transition={{ repeat: Infinity, duration: 4.6, ease: 'easeInOut' }}
        >
          <rect x="86" y="102" width="56" height="26" rx="8" fill="var(--color-surface)" />
          <circle cx="99" cy="115" r="6" fill="var(--color-primary)" />
          <path d="M99 115 L99 109 A6 6 0 0 1 105 115 Z" fill="var(--color-light)" />
          <rect x="111" y="111" width="22" height="3" rx="1.5" fill="var(--color-ink-2)" />
          <rect x="111" y="117" width="15" height="3" rx="1.5" fill="var(--color-light)" />
        </motion.g>

        <motion.g
          animate={{ y: [0, -4, 0] }}
          transition={{ repeat: Infinity, duration: 3.8, ease: 'easeInOut', delay: 0.4 }}
        >
          <rect x="200" y="38" width="38" height="32" rx="9" fill="var(--color-surface)" />
          <path d="M215 70 L219 76 L223 70 Z" fill="var(--color-surface)" />
          <circle cx="219" cy="54" r="9" fill="var(--color-secondary)" />
          <path d="M219 54 V45 A9 9 0 0 1 228 54 Z" fill="var(--color-light)" />
        </motion.g>

        <motion.g
          animate={{ y: [0, 4, 0] }}
          transition={{ repeat: Infinity, duration: 4.2, ease: 'easeInOut', delay: 0.8 }}
        >
          <rect x="248" y="62" width="40" height="30" rx="8" fill="var(--color-surface)" />
          <path d="M258 84 L265 77 L271 80 L280 70" stroke="var(--color-ink-1)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="280" cy="70" r="2.2" fill="var(--color-light)" />
        </motion.g>
      </svg>
    </div>
  )
}
