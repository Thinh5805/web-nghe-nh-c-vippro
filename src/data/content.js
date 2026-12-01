// Authentic data, VHS cassette catalog, Teletext Nightfax pages, Essays, Work, Projects & BASIC filesystem

export const SITE_META = {
  name: 'Felix Rieseberg',
  role: 'Engineering at Anthropic · Electron Co-Maintainer',
  intro:
    'I work on Claude at Anthropic. Electron co-maintainer. Maintainer of too many little open source projects. Some of it is on VHS.',
  location: 'Berlin / San Francisco · 52.4986° N, 13.4033° E'
};

export const SOUNDTRACKS = [
  {
    id: 'deep-field',
    number: '01',
    title: 'Deep Field',
    subtitle: 'C# Minor · 34.6 Hz Drone · 6×4-Bar Progression',
    bpm: 64,
    keySignature: 'C#m',
    description:
      'Six four-bar chords in C# minor (C#m(add9), Amaj7(#11), F#m9, F#m(add9)/G#, C#m(add9), B) suspended over a continuous C#1 analog sub-drone at 34.65 Hz.'
  },
  {
    id: 'late-shift',
    number: '02',
    title: 'Late Shift',
    subtitle: '32-Bar AABA Nocturne · Kreuzberg 02:15',
    bpm: 76,
    keySignature: 'F#m',
    description:
      'A 32-bar AABA late-night jazz-noir arrangement with warm Rhodes electric piano voicings, brushed tape percussion, muted bass, and analog lead.'
  },
  {
    id: 'herzog-suite',
    number: '03',
    title: 'Encounters (Tape Loop)',
    subtitle: 'Ambient Cello & Felt Piano · 54 BPM',
    bpm: 54,
    keySignature: 'Dm',
    description:
      'Bowed synthetic cello harmonics, slow tape wow & flutter modulation, and sparse felt-piano intervals inspired by Werner Herzog documentaries.'
  }
];

export const VHS_TAPES = [
  {
    id: 'penguin',
    code: 'VHS-01',
    spineTitle: 'ENCOUNTERS / PENGUIN',
    title: 'Encounters at the Edge of the Prompt',
    year: '2026',
    runtime: '04:18',
    shellColor: '#1f262e',
    labelBg: '#dbe7f3',
    labelStripe: '#2979ff',
    glowColor: '#6bb8ff',
    mode: 'penguin',
    summary:
      'A bleak, Herzog-esque CGI documentary following one lone penguin marching away from the colony toward 5,000 km of interior mountains and cloud VMs.',
    narration: [
      'And here, heading toward the interior of the vast continent...',
      'Neither towards the feeding grounds, nor back to the safety of localhost.',
      'With 5,000 kilometers of unspoken prompts ahead of him, he walks alone.',
      'Why does he abandon the pull request? Dr. Ainsworth tried turning him back.',
      'Yet immediately, with quiet determination, he resumed his march toward the mountains.',
      'In the distance, sixty parallel threads hum beneath the Antarctic aurora.'
    ]
  },
  {
    id: 'anthropic',
    code: 'VHS-02',
    spineTitle: 'ANTHROPIC · CLAUDE',
    title: 'Anthropic — Claude, Cowork & Code Desktop',
    year: '2025–2026',
    runtime: '12:40',
    shellColor: '#25201c',
    labelBg: '#f3e7d8',
    labelStripe: '#d97757',
    glowColor: '#ff9d6c',
    mode: 'anthropic',
    summary:
      'Leading engineering for Claude desktop experiences, Claude Cowork, and multi-agent cloud orchestration.',
    narration: [
      'ANTHROPIC ARCHIVE · SAN FRANCISCO / REMOTE',
      'Building Claude.ai desktop apps, Claude Cowork & Claude Code Desktop.',
      '60 autonomous threads orchestrating Blender, WebGL shaders, and synthesizers.',
      'Taste, empathy, and rapid working prototypes over whiteboard trivia.'
    ]
  },
  {
    id: 'windows95',
    code: 'VHS-03',
    spineTitle: 'WINDOWS 95 / MAC.JS',
    title: 'Retro OS Emulation — Windows 95 & macintosh.js',
    year: '2018–2026',
    runtime: '19:95',
    shellColor: '#1b2628',
    labelBg: '#e4efe9',
    labelStripe: '#008080',
    glowColor: '#35d0ba',
    mode: 'retro-os',
    summary:
      'Full Windows 95 and 1991 Macintosh Quadra 900 operating systems running entirely in JavaScript, WebAssembly, and Electron.',
    narration: [
      'BOOTING C:\\WINDOWS\\COMMAND.COM ... OK',
      'Windows 95 and Macintosh Quadra 900 (System 7) compiled to WebAssembly.',
      'Complete with Doom, Minesweeper, Solitaire, Paint, and dial-up nostalgia.',
      'Downloaded by millions of wonderfully unproductive engineers.'
    ]
  },
  {
    id: 'electron',
    code: 'VHS-04',
    spineTitle: 'ELECTRON & FIDDLE',
    title: 'Electron Framework, Fiddle & Relic C99',
    year: '2016–2026',
    runtime: '24:00',
    shellColor: '#1d2230',
    labelBg: '#e2e9f7',
    labelStripe: '#47848f',
    glowColor: '#7be0f5',
    mode: 'electron',
    summary:
      'A decade co-maintaining Electron, creating Electron Fiddle, Language Model Builder, Clippy, and Relic for vintage Unix/OSes.',
    narration: [
      'ELECTRON CORE GOVERNANCE & RELEASE ENGINEERING',
      'Powering cross-platform desktop software across macOS, Windows, and Linux.',
      'Electron Fiddle: zero-setup playground for testing any Electron binary.',
      'Relic: a portable C99 coding agent running on ancient operating systems.'
    ]
  },
  {
    id: 'notion-stripe',
    code: 'VHS-05',
    spineTitle: 'NOTION · STRIPE',
    title: 'Notion Desktop & Stripe Core Payments API',
    year: '2021–2025',
    runtime: '16:12',
    shellColor: '#231f2d',
    labelBg: '#ece6f6',
    labelStripe: '#635bff',
    glowColor: '#9b8cff',
    mode: 'fintech-docs',
    summary:
      'Engineering Notion’s Mac/Windows desktop architecture (2023–2025) and Stripe’s high-reliability core payments APIs (2021–2023).',
    narration: [
      '2023–2025 · NOTION: Desktop native plumbing, tabs, offline cache & speed.',
      '2021–2023 · STRIPE: Core Payments APIs, idempotency, global latency.',
      'Obsessing over frame times, crash-free sessions, and sharp developer tools.'
    ]
  },
  {
    id: 'slack-msft',
    code: 'VHS-06',
    spineTitle: 'SLACK · MICROSOFT',
    title: 'Slack Desktop & Microsoft Open Source',
    year: '2011–2021',
    runtime: '28:05',
    shellColor: '#281e26',
    labelBg: '#f6e4ef',
    labelStripe: '#e01e5a',
    glowColor: '#ff6ba8',
    mode: 'early-career',
    summary:
      'Five years building and leading Slack’s desktop client, preceded by five years at Microsoft making Node.js & npm thrive on Windows.',
    narration: [
      '2016–2021 · SLACK: Rewriting & scaling the desktop client from IC to EM.',
      '2011–2016 · MICROSOFT: Munich to San Francisco — open-source & Node on Windows.',
      'Teaching npm install & windows-build-tools to behave nicely on NTFS.'
    ]
  }
];

export const WORK_HISTORY = [
  {
    company: 'Anthropic',
    period: '2025 — Present',
    role: 'Member of Technical Staff / Engineering Lead',
    tapeId: 'anthropic',
    description:
      'Leading engineering across Claude.ai desktop experiences, Claude Cowork, and Claude Code Desktop. Exploring multi-agent creative and engineering workflows.'
  },
  {
    company: 'Notion',
    period: '2023 — 2025',
    role: 'Software Engineer · Desktop & Web Plumbing',
    tapeId: 'notion-stripe',
    description:
      'Worked on Notion’s macOS and Windows applications, multi-window architecture, native integrations, and client runtime performance.'
  },
  {
    company: 'Stripe',
    period: '2021 — 2023',
    role: 'Staff / Engineering · Core Payments APIs',
    tapeId: 'notion-stripe',
    description:
      'Spent two years building and hardening Stripe’s core payments APIs and developer-facing infrastructure.'
  },
  {
    company: 'Slack',
    period: '2016 — 2021',
    role: 'Staff Engineer → Senior Engineering Manager',
    tapeId: 'slack-msft',
    description:
      'Nearly five years building Slack’s cross-platform desktop application across macOS, Windows, and Linux, growing from founding desktop engineer to managing the team.'
  },
  {
    company: 'Microsoft',
    period: '2011 — 2016',
    role: 'Senior Technical Evangelist & Open Source Engineer',
    tapeId: 'slack-msft',
    description:
      'Started in Munich working on mobile platforms before moving to San Francisco to focus on open source, Electron, and making Node.js / npm native builds painless on Windows.'
  }
];

export const OPEN_SOURCE_PROJECTS = [
  {
    name: 'Electron',
    year: '2016 — Present',
    tag: 'Co-Maintainer',
    tapeId: 'electron',
    url: 'https://github.com/electron/electron',
    description:
      'Build cross-platform desktop apps with JavaScript, HTML, and CSS. Longtime governance member and maintainer.'
  },
  {
    name: 'windows95',
    year: '2018 — Present',
    tag: '43k+ ★ · v86 / Electron',
    tapeId: 'windows95',
    url: 'https://github.com/felixrieseberg/windows95',
    description:
      'Microsoft Windows 95 packaged as a standalone cross-platform app running entirely in JavaScript via x86 emulation.'
  },
  {
    name: 'macintosh.js',
    year: '2020 — Present',
    tag: '16k+ ★ · Quadra 900',
    tapeId: 'windows95',
    url: 'https://github.com/felixrieseberg/macintosh.js',
    description:
      'A virtual 1991 Apple Macintosh Quadra 900 running Mac OS System 8.1, complete with classic games and pre-installed software.'
  },
  {
    name: 'Electron Fiddle',
    year: '2018 — Present',
    tag: 'Developer Tooling',
    tapeId: 'electron',
    url: 'https://github.com/electron/fiddle',
    description:
      'The easiest way to get started with Electron — prototype, bisect versions, and publish gists in seconds.'
  },
  {
    name: 'Language Model Builder',
    year: '2025',
    tag: 'Interactive AI',
    tapeId: 'anthropic',
    url: 'https://github.com/felixrieseberg',
    description:
      'Hands-on educational workbench for training, inspecting, and visualizing small transformer language models in the browser.'
  },
  {
    name: 'Relic',
    year: '2026',
    tag: 'Portable C99',
    tapeId: 'electron',
    url: 'https://github.com/felixrieseberg',
    description:
      'A minimal autonomous coding agent written in strictly portable C99 so ancient workstations and retro Unix boxes can talk to modern LLMs.'
  },
  {
    name: 'Clippy',
    year: '2025',
    tag: 'Nostalgia + Local LLM',
    tapeId: 'windows95',
    url: 'https://github.com/felixrieseberg/clippy',
    description:
      'It looks like you’re writing a prompt! The classic 1997 Office assistant resurrected on your desktop with local LLMs.'
  }
];

export const BLOG_POSTS = [
  {
    slug: 'hunger-beats-tenure',
    teletextPage: 101,
    date: 'Oct 27, 2026',
    readTime: '6 min read',
    title: 'Hunger beats tenure: Advice for junior engineers',
    excerpt:
      'Why I stopped running traditional algorithmic coding interviews, and why high-agency builders shipping real prototypes are outrunning tenured habits.',
    content: [
      'A few months ago, I stopped giving traditional coding interviews on my teams. When a frontier model can both generate and solve an isolated LeetCode-style puzzle faster and cleaner than almost any human in the room, watching someone invert a tree on a shared pad stops telling you anything useful about how they will build software on Monday morning.',
      'What surprised me even more is who started thriving once execution became radically cheaper: early-career engineers with relentless curiosity. Hunger beats tenure. Tenured engineers carry deep mental models of failure modes—which still matters enormously—but they also carry scar tissue about how "expensive" an experiment supposedly is.',
      'Right now, a hungry junior engineer who spends a weekend turning a weird hunch into three working prototypes—complete with real data, rough edges, and genuine product empathy—frequently runs circles around someone waiting two weeks for an architecture review doc.',
      'When people ask what replaces the coding puzzle in hiring, my answer is simple: show me small, working things you built because you cared. Taste, user empathy, principled system thinking, and the agency to close the loop from idea to running artifact—those cannot be faked.'
    ]
  },
  {
    slug: 'made-by-mechanical-means',
    teletextPage: 102,
    date: 'Sep 27, 2026',
    readTime: '11 min read',
    title: 'Made by mechanical means',
    excerpt:
      'Redesigning this entire website into an interactive 1990s rainy Berlin room—complete with Blender CGI, depth-mapped rain shaders, three synthesized soundtracks, and a Herzog penguin—without writing local code.',
    content: [
      'Every few years I rebuild this personal site. Usually that means a minimalist single-column stylesheet and a weekend tweaking typography. This time I wanted the kind of moody, tactile room a 1990s German thriller would give an investigative journalist on a rainy night in Berlin—and I wanted to build it without writing or running a single line of code locally.',
      'Instead, roughly sixty parallel Claude threads ran across cloud containers—driving headless Blender via Python scripts to model VHS cassettes with hinged doors, baking soft path-traced light atlases, and generating multi-channel depth maps so masts and Kreuzberg rooftops slide naturally behind rain-streaked glass.',
      'Everything that moves—knobs, VCR flaps, tape reels, LEDs, and the CRT bounce light—reacts dynamically in WebGL. Slot a blue VHS cassette into the VCR and the custom screen shader shifts the ambient bounce light across the desk.',
      'Even the music was composed and synthesized from scratch in code. Having zero music theory background myself, I asked for nocturnal room music and got back "Deep Field": six four-bar chords in C# minor (C#m(add9), Amaj7(#11), F#m9, F#m(add9)/G#, C#m(add9), B) floating over a 34.6 Hz C#1 drone, alongside "Late Shift," a 32-bar AABA piece.',
      'Of course, a 3D simulator is a terrible way to skim a resume on bad airport Wi-Fi—which is why the HI-FI / LO-FI / AUTO switch in the header lets you strip everything back to clean hypertext whenever you want.'
    ]
  },
  {
    slug: 'how-to-be-more-ambitious',
    teletextPage: 103,
    date: 'May 14, 2026',
    readTime: '5 min read',
    title: 'How to be more ambitious',
    excerpt:
      'Ambition is a muscle trained in small rooms: raising the ceiling on what you attempt when the cost of trying drops by an order of magnitude.',
    content: [
      'Most unshipped software dies not from technical impossibility, but from pre-emptive self-censorship. We quietly scope down our own ideas before we even open an editor because we price in weeks of boilerplate, asset wrangling, or unfamiliar tooling.',
      'When you notice that friction evaporating, you have two choices: ship the exact same safe roadmap twenty percent faster, or attempt things that would have looked mildly unhinged for one person to try two years ago.',
      'Surround yourself with people whose default reaction to a strange prototype is "what happens if we push that ten times further?" Ambition turns out to be remarkably contagious.'
    ]
  },
  {
    slug: 'desktop-apps-craft',
    teletextPage: 104,
    date: 'Nov 19, 2025',
    readTime: '7 min read',
    title: 'Sweating the frame budget in desktop software',
    excerpt:
      'Lessons from ten years of Electron, Slack, and Notion: startup latency, native menus, memory discipline, and why software should feel instantaneous.',
    content: [
      'Users forgive a lot, right up until clicking a button feels soggy. Across a decade of working on Slack, Notion, Electron, and Claude on the desktop, almost every perceived "framework limitation" turned out to be an unmeasured main-thread stall or eager startup bundle.',
      'Measure cold start on an underpowered Windows laptop with real antivirus enabled. Lazy-load aggressively, respect OS conventions, keep IPC payloads tiny, and treat sub-16ms input response as a moral obligation.'
    ]
  },
  {
    slug: 'running-windows-95-in-javascript',
    teletextPage: 105,
    date: 'Aug 23, 2024',
    readTime: '8 min read',
    title: 'Notes on emulating 1995 in a browser tab',
    excerpt:
      'How x86 WebAssembly virtualization, snapshotted state images, and nostalgia turned a weekend hack into a cultural time capsule.',
    content: [
      'Booting an unmodified 1995 operating system inside JavaScript still feels slightly illegal in the best possible way. By snapshotting CPU and RAM state right after cold boot, visitors drop straight onto the teal desktop in under two seconds.',
      'Software preservation works best when there is zero ceremony between curiosity and clicking the Start button.'
    ]
  }
];

export const TELETEXT_PAGES = {
  100: {
    page: 100,
    header: 'NIGHTFAX 100',
    banner: 'FELIX RIESEBERG · BERLIN NIGHT SERVICE',
    color: '#00ffff',
    lines: [
      '╔══════════════════════════════════════╗',
      '║  TELETEXT 100 · NIGHTFAX INDEX       ║',
      '╚══════════════════════════════════════╝',
      '',
      ' 101  ESSAY: HUNGER BEATS TENURE',
      ' 102  ESSAY: MADE BY MECHANICAL MEANS',
      ' 103  ESSAY: HOW TO BE MORE AMBITIOUS',
      ' 104  WORK & VHS CASSETTE DIRECTORY',
      ' 105  AUDIO SYNTHESIS & NIGHT WEATHER',
      ' 106  BASIC 1.10 COMPUTER MANUAL',
      '',
      ' ──────────────────────────────────────',
      ' CLICK PAGE NO. OR USE [P-] [P+] KEYS',
      ' CH1: VCR   CH2: RADAR   CH4: PENGUIN'
    ]
  },
  101: {
    page: 101,
    header: 'NIGHTFAX 101',
    banner: 'POSTS · OCT 27 2026',
    color: '#ffff33',
    lines: [
      'HUNGER BEATS TENURE',
      'Advice for junior engineers',
      '───────────────────────────────────────',
      'Traditional coding puzzles no longer',
      'measure real engineering signal when',
      'models solve them instantaneously.',
      '',
      'When execution gets cheap, agency,',
      'curiosity, product empathy, and shipping',
      'working prototypes beat passive tenure.',
      '',
      '► Read full essay below in Posts',
      '► [100] Index          [102] Next Essay'
    ]
  },
  102: {
    page: 102,
    header: 'NIGHTFAX 102',
    banner: 'POSTS · SEP 27 2026',
    color: '#33ff66',
    lines: [
      'MADE BY MECHANICAL MEANS',
      '60 Claude threads & zero local code',
      '───────────────────────────────────────',
      'This room—VHS tapes, rain depth shaders,',
      'CRT dynamic lighting, and Herzog penguin',
      'parody—was orchestrated via cloud agents',
      'driving Python, Blender, and WebAudio.',
      '',
      'Soundtracks synthesized from score:',
      '• Deep Field (C#m, 34.6Hz drone)',
      '• Late Shift (32-bar AABA nocturne)',
      '',
      '► [100] Index          [103] Next Essay'
    ]
  },
  103: {
    page: 103,
    header: 'NIGHTFAX 103',
    banner: 'POSTS · MAY 14 2026',
    color: '#ff66ff',
    lines: [
      'HOW TO BE MORE AMBITIOUS',
      'Raising the ceiling on experiments',
      '───────────────────────────────────────',
      'Most great software dies from quiet',
      'self-censorship before line one.',
      '',
      'When prototyping drops from weeks to',
      'hours, do not just ship the old safe',
      'roadmap 20% faster—attempt the weird,',
      'unreasonable ideas.',
      '',
      '► [100] Index          [104] VHS Guide'
    ]
  },
  104: {
    page: 104,
    header: 'NIGHTFAX 104',
    banner: 'VHS ARCHIVE · WORK HISTORY',
    color: '#00ffff',
    lines: [
      'DESKTOP VHS TAPE CATALOG (SLOT IN CH1)',
      '───────────────────────────────────────',
      'VHS-01  ENCOUNTERS (NIHILISTIC PENGUIN)',
      'VHS-02  ANTHROPIC · CLAUDE (2025-NOW)',
      'VHS-03  WINDOWS 95 & MACINTOSH.JS',
      'VHS-04  ELECTRON & FIDDLE (2016-NOW)',
      'VHS-05  NOTION & STRIPE (2021-2025)',
      'VHS-06  SLACK & MICROSOFT (2011-2021)',
      '',
      'TIP: Click any VHS tape on the desk',
      'to load it into the VCR on Channel 1!',
      '► [100] Index          [105] Weather'
    ]
  },
  105: {
    page: 105,
    header: 'NIGHTFAX 105',
    banner: 'KREUZBERG METEO & SYNTH DECK',
    color: '#66ccff',
    lines: [
      'BERLIN NIGHT REPORT · 23:47 CET',
      '───────────────────────────────────────',
      'CONDITIONS : STEADY RAIN / WET COBBLES',
      'TEMP / WIND: 8.2 C  ·  WNW 14 KM/H',
      'BAROMETER  : 1004 HPA FALLING',
      '',
      'STEREO SYNTHESIS DECK:',
      'TRK 01  DEEP FIELD   (C#m · 34.6Hz)',
      'TRK 02  LATE SHIFT   (F#m · 32b AABA)',
      'TRK 03  ENCOUNTERS   (Dm  · TAPE LOOP)',
      '',
      '► [100] Index          [106] BASIC PC'
    ]
  },
  106: {
    page: 106,
    header: 'NIGHTFAX 106',
    banner: 'FELIX-BASIC VERSION 1.10 GUIDE',
    color: '#33ff66',
    lines: [
      'CORNER TERMINAL · BASIC V1.10 COMMANDS',
      '───────────────────────────────────────',
      'HELP       List terminal commands',
      'FILES      Read 5.25" diskette catalog',
      'ABOUT      Run biographical program',
      'PENGUIN    Run ASCII Antarctica demo',
      'SNAKE      Play Phosphor Snake mini-game',
      'MUSIC 1-3  Switch room synth soundtrack',
      'AMBER      Toggle P3 Amber / P1 Green',
      '',
      'Click the corner PC monitor to type!',
      '► [100] Return to Index'
    ]
  }
};

export const ONLINE_LINKS = [
  {
    label: 'GitHub',
    handle: '@felixrieseberg',
    url: 'https://github.com/felixrieseberg',
    note: 'Open source, Electron, Windows 95, macintosh.js, Relic'
  },
  {
    label: 'X / Twitter',
    handle: '@felixrieseberg',
    url: 'https://x.com/felixrieseberg',
    note: 'Occasional engineering notes & weird prototypes'
  },
  {
    label: 'Bluesky',
    handle: '@felixrieseberg.com',
    url: 'https://bsky.app/profile/felixrieseberg.com',
    note: 'Threads on Claude, desktop craft, and mechanical means'
  },
  {
    label: 'LinkedIn',
    handle: 'in/felixrieseberg',
    url: 'https://www.linkedin.com/in/felixrieseberg',
    note: 'Work history from Munich to San Francisco'
  },
  {
    label: 'RSS Feed',
    handle: '/rss.xml',
    url: '#subscribe',
    note: 'Full-text Atom/RSS feed — updated a few times a year'
  }
];
