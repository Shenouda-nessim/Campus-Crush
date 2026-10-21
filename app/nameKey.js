// Shared by the browser (when a profile is created) and the server (when searching),
// so both sides turn a name into exactly the same lookup key.
export function nameKey(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // strip accents
    .toLowerCase()
    .replace(/[^a-z\s'-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
export const isFullName = (key) => key.length >= 5 && key.split(" ").length >= 2;
