export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return idx === 0 ? `${bytes} B` : `${value.toFixed(value >= 100 ? 0 : 1)} ${units[idx]}`;
}

export function formatDate(ms: number | null): string {
  if (ms === null) return "—";
  const date = new Date(ms);
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function getFolderTitle(path: string): string {
  const cleaned = path.replace(/[\\/]+$/, "");
  if (!cleaned) return path;
  if (/^[A-Za-z]:$/.test(cleaned)) {
    return `Local Disk (${cleaned})`;
  }
  const parts = cleaned.split(/[\\/]/);
  return parts[parts.length - 1] || path;
}

export interface BreadcrumbSegment {
  label: string;
  path: string;
}

export function parseBreadcrumbs(path: string): BreadcrumbSegment[] {
  const trimmed = path.trim();
  if (!trimmed) return [];

  // Handle Windows drive paths like C:\Users\hakim
  const driveMatch = /^([A-Za-z]:)(?:[\\/](.*))?$/.exec(trimmed);
  if (driveMatch) {
    const drive = driveMatch[1];
    const rest = driveMatch[2] ?? "";
    const segments: BreadcrumbSegment[] = [{ label: drive, path: `${drive}\\` }];
    const parts = rest.split(/[\\/]+/).filter(Boolean);
    let current = `${drive}\\`;
    for (const part of parts) {
      current = current.endsWith("\\") ? `${current}${part}` : `${current}\\${part}`;
      segments.push({ label: part, path: current });
    }
    return segments;
  }

  return [{ label: trimmed, path: trimmed }];
}
