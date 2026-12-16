// Which lien a mortgage or HELOC is on its property (Chris 2026-12-15: the
// one thing UWM's liability panel asked that Blueprint did not). Stored on a
// debt row as `lienPos`: "1st" / "2nd" / "3rd", "" = not set. Never guessed:
// a row with no pick stays blank, and only the 3.4 file falls back to its own
// rule (the first mortgage linked to a property is its first lien).
export const LIEN_POSITIONS = ["1st", "2nd", "3rd"];

const TO_MISMO = { "1st": "FirstLien", "2nd": "SecondLien", "3rd": "ThirdLien" };
const FROM_MISMO = { FirstLien: "1st", SecondLien: "2nd", ThirdLien: "3rd" };

export const lienToMismo = (pos) => TO_MISMO[pos] || "";
export const lienFromMismo = (v) => FROM_MISMO[String(v || "").trim()] || "";
export const isLienDebt = (d) => !!d && (d.type === "Mortgage" || d.type === "HELOC");
