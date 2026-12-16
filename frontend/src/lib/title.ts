/** Mirrors backend title_from_filename for instant display before the upload returns. */
const COMPOUND =
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|single|multi|double|\d+)[ -](storey|storeyed|story|floor|bed|bedroom|room|bay)\b/gi;

export function titleFromFilename(filename: string): string {
  const stem = filename
    .replace(/\.[^.]+$/, "")
    .replace(/[_\s]+/g, " ")
    .trim()
    .replace(COMPOUND, "$1-$2");
  return stem ? stem[0].toUpperCase() + stem.slice(1) : "Untitled BOQ";
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const ACCEPTED = [".xlsx", ".xlsm", ".csv", ".pdf"] as const;
export const MAX_MB = 10;

/** Client-side check before upload; the server checks again. Null when acceptable. */
export function validateFile(file: {
  name: string;
  size: number;
}): string | null {
  const ext = file.name.toLowerCase().match(/\.[^.]+$/)?.[0] ?? "";
  if (!ACCEPTED.includes(ext as (typeof ACCEPTED)[number])) {
    return `${file.name} is not a BOQ file this tool reads. Use Excel (.xlsx), CSV or a PDF with selectable text.`;
  }
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.size > MAX_MB * 1024 * 1024) {
    return `${file.name} is ${formatBytes(file.size)}; the limit is ${MAX_MB} MB. Split the BOQ or remove embedded images.`;
  }
  return null;
}
