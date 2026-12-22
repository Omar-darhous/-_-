/**
 * Official Egyptian Dar al-Ifta Ramadan & Eid al-Fitr date overrides, keyed by Hijri year.
 *
 * Leave empty until official crescent sighting is announced.
 * Ramadan and Eid confirmations are independent:
 * - Set `ramadanStart` ('YYYY-MM-DD') when 1 Ramadan is officially confirmed (Eid stays estimated).
 * - Set `eidStart` ('YYYY-MM-DD') when 1 Shawwal is officially confirmed (duration must be 29 or 30 days).
 * - Corrections reach existing PWA installations via normal Service Worker shell updates.
 *
 * Example (for documentation only — do not add speculative future dates with confirmed: true):
 * 1448: {
 *   ramadanStart: '2027-02-08',
 *   ramadanConfirmed: true,
 *   eidStart: '2027-03-10',
 *   eidConfirmed: true,
 *   eidDays: 3
 * }
 */
export const SEASON_OVERRIDES = Object.freeze({});
