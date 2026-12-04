export const CARD_GAP = 14;

export type CardPosition = { x: number; y: number };

export interface BentoCardInput {
  id: string;
  itemCount: number;
}

export interface BentoTileGrid {
  cols: number;
  rows: number;
  tileRowHeight: number;
  pageSize: number;
}

export interface BentoCardLayout {
  id: string;
  widthWeight: number;
  width: number;
  height: number;
  tileGrid: BentoTileGrid;
}

export interface BentoRowLayout {
  heightWeight: number;
  height: number;
  cards: BentoCardLayout[];
}

export function validPosition(value: unknown): value is CardPosition {
  if (!value || typeof value !== 'object') return false;
  const { x, y } = value as CardPosition;
  return Number.isInteger(x) && x >= 0 && Number.isInteger(y) && y >= 0;
}

function cardWeight(itemCount: number): number {
  return Math.max(3, itemCount) + 4;
}

function computeCardTileGrid(
  itemCount: number,
  cardWidth: number,
  cardHeight: number,
): BentoTileGrid {
  const innerW = Math.max(60, cardWidth - 24);
  const innerH = Math.max(54, cardHeight - 42 - 20);
  const minTileW = cardWidth < 220 ? 74 : 92;
  const minTileH = innerH < 72 ? 52 : 64;
  const maxCols = Math.max(1, Math.floor((innerW + 8) / (minTileW + 8)));
  const maxRows = Math.max(1, Math.floor((innerH + 8) / (minTileH + 8)));
  const capacity = maxCols * maxRows;

  if (itemCount <= 0) {
    return {
      cols: Math.min(2, maxCols),
      rows: 1,
      tileRowHeight: Math.max(52, Math.min(88, innerH)),
      pageSize: capacity,
    };
  }

  if (itemCount > capacity) {
    const tileRowHeight = Math.max(
      48,
      Math.min(104, Math.floor((innerH - (maxRows - 1) * 8) / maxRows)),
    );
    return {
      cols: maxCols,
      rows: maxRows,
      tileRowHeight,
      pageSize: capacity,
    };
  }

  let bestCols = maxCols;
  let bestRows = maxRows;
  let bestScore = Number.POSITIVE_INFINITY;
  let found = false;

  const limitC = Math.min(itemCount, maxCols);
  for (let c = 1; c <= limitC; c += 1) {
    const r = Math.ceil(itemCount / c);
    if (r > maxRows) continue;
    const tw = (innerW - (c - 1) * 8) / c;
    const th = Math.min(108, (innerH - (r - 1) * 8) / r);
    const waste = (c * r - itemCount) / (c * r);
    const fillRatio = (r * th + (r - 1) * 8) / Math.max(1, innerH);
    const score =
      Math.abs(Math.log((tw / Math.max(1, th)) / 1.3)) +
      waste * 0.95 +
      (1 - Math.min(1, fillRatio)) * 0.4;
    if (score < bestScore) {
      bestScore = score;
      bestCols = c;
      bestRows = r;
      found = true;
    }
  }

  if (!found) {
    bestCols = maxCols;
    bestRows = maxRows;
  }

  const tileRowHeight = Math.max(
    52,
    Math.min(108, Math.floor((innerH - (bestRows - 1) * 8) / bestRows)),
  );

  return {
    cols: bestCols,
    rows: bestRows,
    tileRowHeight,
    pageSize: Math.max(itemCount, bestCols * bestRows),
  };
}

export function computeBentoLayout(
  cards: BentoCardInput[],
  width: number,
  height: number,
  gap = CARD_GAP,
): BentoRowLayout[] {
  const n = cards.length;
  if (n === 0) return [];

  const safeW = Math.max(240, width);
  const safeH = Math.max(200, height);

  let rowCount = 1;
  if (n <= 2) {
    rowCount = 1;
  } else if (n === 3) {
    rowCount = safeW >= 900 ? 1 : 2;
  } else if (n <= 6) {
    rowCount = 2;
  } else if (n <= 8) {
    rowCount = safeW >= 1360 && safeH < 820 ? 2 : 3;
  } else if (n === 9) {
    rowCount = 3;
  } else {
    rowCount = Math.max(2, Math.min(4, Math.round(Math.sqrt(n * (safeH / safeW) * 1.45))));
  }
  rowCount = Math.min(n, Math.max(1, rowCount));

  const baseCount = Math.floor(n / rowCount);
  const remainder = n % rowCount;
  const rowSlices: BentoCardInput[][] = [];
  let cursor = 0;
  for (let i = 0; i < rowCount; i += 1) {
    const count = baseCount + (i < remainder ? 1 : 0);
    rowSlices.push(cards.slice(cursor, cursor + count));
    cursor += count;
  }

  const rawWeights = rowSlices.map((rowCards) =>
    Math.pow(
      rowCards.reduce((sum, card) => sum + cardWeight(card.itemCount), 0),
      0.85,
    ),
  );
  const avgRawWeight = rawWeights.reduce((sum, w) => sum + w, 0) / rawWeights.length;
  const minRowWeight = avgRawWeight * 0.65;
  const heightWeights = rawWeights.map((w) => Math.max(w, minRowWeight));
  const totalHeightWeight = heightWeights.reduce((sum, w) => sum + w, 0);
  const availableHeight = Math.max(1, safeH - (rowCount - 1) * gap);

  return rowSlices.map((rowCards, rowIndex) => {
    const heightWeight = heightWeights[rowIndex];
    const rowHeight = availableHeight * (heightWeight / totalHeightWeight);
    const totalWidthWeight = rowCards.reduce((sum, card) => sum + cardWeight(card.itemCount), 0);
    const availableWidth = Math.max(1, safeW - (rowCards.length - 1) * gap);

    return {
      heightWeight,
      height: rowHeight,
      cards: rowCards.map((card) => {
        const widthWeight = cardWeight(card.itemCount);
        const cardWidth = availableWidth * (widthWeight / totalWidthWeight);
        return {
          id: card.id,
          widthWeight,
          width: cardWidth,
          height: rowHeight,
          tileGrid: computeCardTileGrid(card.itemCount, cardWidth, rowHeight),
        };
      }),
    };
  });
}
