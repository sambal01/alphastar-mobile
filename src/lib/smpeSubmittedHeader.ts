// Reserve the badge's own column so it never drops below the SMAPE title.
export function submittedSmpeHeaderLayout(headerWidth: number) {
  const width = Number.isFinite(headerWidth) && headerWidth > 0 ? headerWidth : 310;
  const compact = width < 290;
  const logoSize = compact ? 36 : 44;
  const gap = compact ? 6 : 8;
  const badgeWidth = compact ? 98 : 108;
  const titleWidth = Math.max(0, width - logoSize - gap * 2 - badgeWidth);
  // The longer title line is about 10.3 em in the bundled Inter SemiBold font.
  const titleFontSize = Math.min(compact ? 12 : 14, Math.max(10, titleWidth / 10.5));
  return {
    logoSize, gap, badgeWidth, titleWidth, titleFontSize,
    titleLineHeight: Math.ceil(titleFontSize * 1.3),
    badgeFontSize: compact ? 9 : 9.5,
    badgeLineHeight: compact ? 12 : 13,
    badgePadding: compact ? 6 : 7,
    badgeGap: compact ? 3 : 4,
    clockSize: compact ? 11 : 12,
  };
}
