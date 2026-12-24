const ICONS = Object.freeze({
  brand: '<circle cx="12" cy="12" r="9.2" stroke-width="1.3"/><rect x="6.5" y="6.5" width="11" height="11" rx="1" stroke-width="1.3"/><rect x="6.5" y="6.5" width="11" height="11" rx="1" transform="rotate(45 12 12)" stroke-width="1.3"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/>',
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M9.5 20v-5.5h5V20"/>',
  mushaf: '<path d="M12 5.5C9.5 3.8 5.5 3.5 2.5 4.5v14c3-1 7-.7 9.5 1 2.5-1.7 6.5-2 9.5-1v-14c-3-1-7-.7-9.5 1Z"/><path d="M12 5.5v14"/><path d="M5.5 8.5h3.5M5.5 12h3.5M15 8.5h3.5M15 12h3.5"/>',
  azkar: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
  dua: '<path d="M12 20.5s-6.5-4.3-8.2-8.2A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.2 5.5c-1.7 3.9-8.2 8.2-8.2 8.2Z"/>',
  tasbeeh: '<circle cx="12" cy="11" r="7" stroke-dasharray="2.5 2.5"/><circle cx="12" cy="4" r="1.5" fill="currentColor"/><path d="M12 18v3.5"/>',
  mosque: '<path d="M4 20h16"/><path d="M6 20v-7a6 6 0 0 1 12 0v7"/><path d="M12 3v3"/><path d="M10.5 7.5a2 2 0 0 1 3 0"/><path d="M4 20v-9l-1-2 1-2"/><path d="M20 20v-9l1-2-1-2"/><path d="M10 20v-4a2 2 0 0 1 4 0v4"/>',
  kaaba: '<path d="M5 7.5 12 4l7 3.5v9L12 20l-7-3.5v-9Z"/><path d="M5 7.5 12 11l7-3.5"/><path d="M12 11v9"/><path d="M5 10.2 12 13.7l7-3.5"/><path d="M14.5 13.2v3.6l2-.9v-3.6"/>',
  crescent: '<path d="M16.5 15.5A7 7 0 0 1 9 4.2a7.5 7.5 0 1 0 10.8 10.8 6.9 6.9 0 0 1-3.3.5Z"/>',
  lantern: '<path d="M12 2v2"/><path d="M9 6h6l2 4v6l-2 3H9l-2-3v-6l2-4Z"/><path d="M10 19v2h4v-2"/><path d="M12 9v6"/>',
  play: '<polygon points="7,5 19,12 7,19" fill="currentColor" stroke="none"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3M8 21h8"/>',
  more: '<circle cx="6" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  install: '<path d="M12 3v11"/><path d="m8 10 4 4 4-4"/><path d="M4.5 16.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.4M12 19.6V22M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2 12h2.4M19.6 12H22M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"/>',
  moon: '<path d="M18.5 14.5A7 7 0 0 1 9.5 5.5a7.5 7.5 0 1 0 9 9Z"/>',
  download: '<path d="M12 3v12"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4 17.5v1.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.8-4.9"/>',
  share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.4M8.3 13.3l7.4 4.4"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.1 0l2.8-2.8a5 5 0 0 0-7.1-7.1L11.2 4.7"/><path d="M14 11a5 5 0 0 0-7.1 0L4.1 13.8a5 5 0 0 0 7.1 7.1l1.6-1.6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6.5 7l1 13a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-13"/><path d="M10 11v6M14 11v6"/>',
  refresh: '<path d="M20 11a8 8 0 1 0 2 5.3"/><path d="M20 4v7h-7"/>',
  alert: '<path d="M12 3.5 21 19.5H3L12 3.5Z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.8" r="0.7" fill="currentColor" stroke="none"/>',
  whatsapp: '<path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.5L3.5 20.5l1.3-4.2a8.5 8.5 0 1 1 15.7-4.5Z"/><path d="M9.2 8.7c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.1s.9 2.5 1 2.7c.1.2 1.8 2.8 4.4 3.8 2.1.8 2.6.7 3 .6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.3-.2-.7-.4l-1.4-.7c-.2-.1-.4-.1-.6.2l-.6.8c-.1.1-.3.2-.6.1-.3-.1-1.2-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-.7-1.6Z"/>'
});

export const ICON_NAMES = Object.freeze(Object.keys(ICONS));

export function iconSvg(name, label = '', extraClass = '') {
  const body = ICONS[name];
  if (!body) return '';
  const cls = extraClass ? `ds-icon ${extraClass}` : 'ds-icon';
  const a11y = label
    ? `role="img" aria-label="${String(label).replace(/"/g, '&quot;')}"`
    : 'aria-hidden="true"';
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${body}</svg>`;
}
