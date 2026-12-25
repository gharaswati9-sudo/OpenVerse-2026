export function sortByOwnZoneFirst<T extends { zoneId: string | null }>(
  items: T[],
  ownZoneIds: Set<string>,
): T[] {
  return [...items].sort((a, b) => {
    const aOwn = a.zoneId !== null && ownZoneIds.has(a.zoneId);
    const bOwn = b.zoneId !== null && ownZoneIds.has(b.zoneId);
    if (aOwn !== bOwn) return aOwn ? -1 : 1;
    return 0;
  });
}
