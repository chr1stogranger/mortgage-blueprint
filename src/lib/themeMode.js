// Which theme Blueprint opens in.
//
// Light, always, unless someone on this device switched to dark themselves
// (Chris, 2026-12-01). A link can no longer do it: `?theme=dark` used to open
// Blueprint dark AND save that as the device's choice, so one click from a
// marketing page left a visitor in dark mode for good. The parameter is now
// ignored (MortgageBlueprint still strips it from the address bar).
//
// Because a saved "dark" from one of those links looks the same as a choice
// made by hand, every device is put back to light once (THEME_RESET_KEY).
// After that, the toggle in the header and Settings is the only way to dark,
// and it sticks. index.html runs the same two steps before first paint.
export const THEME_KEY = 'bp_theme_mode';
export const THEME_RESET_KEY = 'bp_theme_light_default_v1';

export function initialThemeMode(storage) {
  try {
    if (storage.getItem(THEME_RESET_KEY) !== '1') {
      storage.setItem(THEME_RESET_KEY, '1');
      storage.setItem(THEME_KEY, 'light');
      return 'light';
    }
    return storage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light'; // private mode, storage blocked
  }
}
