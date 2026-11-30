import { MONO } from '../lib/fonts.js';

// Pinned to the top edge of the sign-in button this device used last
// (src/lib/lastSignIn.js). The button needs position: relative.
export default function LastUsedBadge() {
  return (
    <span style={{
      position: 'absolute', top: -9, right: 16, padding: '2px 8px',
      background: '#E9F7EF', color: '#137333', border: '1px solid #34A853',
      borderRadius: 9999, fontFamily: MONO, fontSize: 10, fontWeight: 600,
      letterSpacing: '0.06em', lineHeight: '14px', textTransform: 'uppercase',
      pointerEvents: 'none', whiteSpace: 'nowrap',
    }}>Last used</span>
  );
}
