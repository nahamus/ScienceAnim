// Field categories with their accent color and a line icon (inline SVG paths).

const svg = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const CATEGORIES = [
  {
    id: 'physics',
    about: 'Motion, waves, light, electricity and energy',
    name: 'Physics',
    color: '#5b8cff',
    icon: svg('<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>'),
  },
  {
    id: 'ai',
    about: 'How machines learn, see and write',
    name: 'AI',
    color: '#ff6b6b',
    icon: svg('<path d="M10 3l1.9 5.1L17 10l-5.1 1.9L10 17l-1.9-5.1L3 10l5.1-1.9z"/><path d="M18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z"/>'),
  },
  {
    id: 'quantum',
    about: 'Qubits, entanglement and the strange rules of the very small',
    name: 'Quantum',
    color: '#e879f9',
    icon: svg('<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="9" ry="3.2"/><path d="M12 12l4.5-6.5"/><circle cx="16.5" cy="5.5" r="1.2" fill="currentColor"/>'),
  },
  {
    id: 'astronomy',
    about: 'Orbits, stars, black holes and the expanding universe',
    name: 'Astronomy',
    color: '#a78bfa',
    icon: svg('<circle cx="12" cy="12" r="4"/><path d="M3 15c3-1 15-6 18-9"/><circle cx="19" cy="5" r="1"/><circle cx="5" cy="19" r="1"/>'),
  },
  {
    id: 'chemistry',
    about: 'Atoms, molecules and how reactions happen',
    name: 'Chemistry',
    color: '#2ee6a6',
    icon: svg('<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 14h9"/>'),
  },
  {
    id: 'biology',
    about: 'DNA, cells, evolution and living systems',
    name: 'Biology',
    color: '#a3e635',
    icon: svg('<path d="M7 3c0 6 10 6 10 12s-10 6-10 6"/><path d="M17 3c0 6-10 6-10 12"/><path d="M8.5 7h7M8.5 17h7M10 12h4"/>'),
  },
  {
    id: 'math',
    about: 'Chance, chaos, fractals and primes',
    name: 'Mathematics',
    color: '#ffb547',
    icon: svg('<path d="M4 18c3 0 4-12 8-12s5 12 8 12"/><path d="M3 12h18"/>'),
  },
  {
    id: 'cs',
    about: 'Algorithms, codes and encryption',
    name: 'Computer Science',
    color: '#ff5fa2',
    icon: svg('<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4M8 9l-2 2 2 2M16 9l2 2-2 2M13 8l-2 6"/>'),
  },
  {
    id: 'tech',
    about: 'How computers, networks and power grids work',
    name: 'Technology',
    color: '#ff8a3d',
    icon: svg('<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 10h4v4h-4zM9 3v4M12 3v4M15 3v4M9 17v4M12 17v4M15 17v4M3 9h4M3 12h4M3 15h4M17 9h4M17 12h4M17 15h4"/>'),
  },
  {
    id: 'earth',
    about: 'Weather, climate, seasons and the planet beneath us',
    name: 'Earth & Climate',
    color: '#38d6f5',
    icon: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

export const ICONS = {
  play: svg('<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>'),
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>'),
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  restart: svg('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4.5h4.5"/>'),
  expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  sliders: svg('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  prev: svg('<path d="M15 5l-7 7 7 7"/>'),
  book: svg('<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M9 7h6"/>'),
  minimize: svg('<path d="M6 15l6-6 6 6"/>'),
  maximize: svg('<path d="M6 9l6 6 6-6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
  offline: svg('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>'),
  shuffle: svg('<path d="M3 7h3c5 0 7 10 12 10h3M3 17h3c2.2 0 3.7-1.9 5-4M15 8.6C16 7.6 17 7 18 7h3M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  link: svg('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>'),
  external: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  record: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>'),
  print: svg('<path d="M7 9V3.5h10V9"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>'),
  code: svg('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>'),
  hand: svg('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5V4a1.5 1.5 0 0 1 3 0v6m0-4.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.5a6 6 0 0 1-5-2.7L4.5 15a1.6 1.6 0 0 1 2.6-1.8L8 14"/>'),
};
