// Stacking order of the app's fixed chrome.
//
// A panel docked on the right (Side Notes, the tax site, the Live PDF) starts
// under the top bar and must sit BELOW it, in the SAME stacking context. The
// app shell is its own context (position: relative, z-index: 1), and the top
// bar and everything that hangs off it (the What's new card, the account
// menu, the people-here list) live inside it. A dock mounted on <body> beats
// the whole shell whatever its number, so it covered those popovers. The docks
// therefore mount into the shell's dock layer (`dockHost`), one step under the
// bar. Keep the three docks on one value so the one opened last still lands
// on top of the others.
export const HEADER_Z = 900;
export const DOCK_Z = 890;
export const DOCK_LAYER_ID = "bp-dock-layer";

// Where a panel mounts. Docked, it goes into the shell's dock layer. A
// full-screen panel (a phone) covers the bar too, so it stays on <body>. The
// shell holds a docked panel back until the layer is on the page
// (`dockEl` in MortgageBlueprint.jsx): a panel that mounted on <body> and
// moved a moment later would run its mount effects twice.
export function dockHost(docked, host) {
 return docked && host ? host : document.body;
}
