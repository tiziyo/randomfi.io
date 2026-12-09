export type TierId = 0 | 1 | 2;

export const TOKEN_SYMBOL = "RFI";

export interface TierMeta {
  id: TierId;
  key: "safe" | "balanced" | "wild";
  name: string;
  koreanName: string;
  tolerance: number;
  weight: number;
  chanceLabel: string;
  description: string;
  accentClass: string;
  badgeClass: string;
  barColor: string;
}

export const TIERS: TierMeta[] = [
  {
    id: 0,
    key: "safe",
    name: "Safe",
    koreanName: "안전형",
    tolerance: 20,
    weight: 1,
    chanceLabel: "41% 적중",
    description: "±20 넓은 범위 · 스트릭 유지에 최적",
    accentClass: "border-emerald-400/60 bg-emerald-500/10 text-emerald-300",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    barColor: "bg-emerald-400",
  },
  {
    id: 1,
    key: "balanced",
    name: "Balanced",
    koreanName: "균형형",
    tolerance: 8,
    weight: 3,
    chanceLabel: "17% 적중",
    description: "±8 핵심 구간 · 3배 가중치 배당",
    accentClass: "border-blue-400/60 bg-blue-500/10 text-blue-300",
    badgeClass: "bg-blue-500/20 text-blue-300 border-blue-500/30",
    barColor: "bg-blue-400",
  },
  {
    id: 2,
    key: "wild",
    name: "Wild",
    koreanName: "잭팟형",
    tolerance: 2,
    weight: 10,
    chanceLabel: "5% 적중",
    description: "±2 정밀 타격 · 10배 초고배당 노림수",
    accentClass: "border-fuchsia-400/60 bg-fuchsia-500/10 text-fuchsia-300",
    badgeClass: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30",
    barColor: "bg-fuchsia-400",
  },
];

export interface RoundView {
  roundId: number;
  startTime: number;
  endTime: number;
  totalPoolRfi: number;
  rolledInRfi: number;
  totalParticipants: number;
  totalWinningWeight: number;
  winningNumber: number;
  resolved: boolean;
  rolledOver: boolean;
  resolver: string;
  buckets: number[];
}

export interface PlayerEntryView {
  guess: number;
  tier: TierId;
  claimed: boolean;
  exists: boolean;
}

export interface ActivityItem {
  id: string;
  player: string;
  guess: number;
  tier: TierId;
  roundId: number;
  txHash: string;
  timestamp: number;
}

export function getCircularDistance(a: number, b: number): number {
  const diff = Math.abs(a - b);
  return diff <= 50 ? diff : 100 - diff;
}

export function isNumberInTierRange(target: number, guess: number, tier: TierId): boolean {
  const meta = TIERS[tier];
  return getCircularDistance(target, guess) <= meta.tolerance;
}

export function formatTierRange(guess: number, tolerance: number): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  const rawLow = guess - tolerance;
  const rawHigh = guess + tolerance;

  if (rawLow >= 0 && rawHigh <= 99) {
    return `${pad(rawLow)} ~ ${pad(rawHigh)}`;
  }
  if (rawLow < 0) {
    const wrapStart = (rawLow + 100) % 100;
    return `${pad(wrapStart)} ~ 99, 00 ~ ${pad(rawHigh)}`;
  }
  const wrapEnd = rawHigh % 100;
  return `${pad(rawLow)} ~ 99, 00 ~ ${pad(wrapEnd)}`;
}

export function formatRfi(amount: number, maxDecimals = 1): string {
  return amount.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
}

export function shortenAddress(addr: string): string {
  if (!addr || addr.length < 10) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

/**
 * Estimates the player's RFI payout if their chosen guess becomes the exact winning number,
 * based on the current prize pool, entry fee, selected tier weight, and crowd bucket density.
 */
export function estimatePayout(params: {
  totalPoolRfi: number;
  entryFeeRfi: number;
  buckets: number[];
  guess: number;
  tier: TierId;
  alreadyEntered: boolean;
}): {
  projectedPoolRfi: number;
  estimatedPayoutRfi: number;
  multiplier: number;
  sharePercent: number;
  isSoloWin: boolean;
  myWeight: number;
} {
  const { totalPoolRfi, entryFeeRfi, buckets, guess, tier, alreadyEntered } = params;
  const projectedPoolRfi = alreadyEntered ? totalPoolRfi : totalPoolRfi + entryFeeRfi;
  const myWeight = TIERS[tier].weight;

  let otherWinningWeight = 0;
  for (let offset = -20; offset <= 20; offset++) {
    const num = (guess + 100 + offset) % 100;
    const dist = Math.abs(offset);
    const bucketIdx = Math.floor(num / 10);
    const bucketCount = Math.max(
      0,
      (buckets[bucketIdx] ?? 0) - (alreadyEntered && bucketIdx === Math.floor(guess / 10) ? 1 : 0)
    );
    const densityPerNumber = bucketCount / 10;

    if (dist <= 2) {
      otherWinningWeight += densityPerNumber * 3.5;
    } else if (dist <= 8) {
      otherWinningWeight += densityPerNumber * 1.5;
    } else {
      otherWinningWeight += densityPerNumber * 0.45;
    }
  }

  const totalExpectedWeight = otherWinningWeight + myWeight;
  const shareRatio = totalExpectedWeight > 0 ? myWeight / totalExpectedWeight : 1;
  const estimatedPayoutRfi = projectedPoolRfi * shareRatio;
  const multiplier = entryFeeRfi > 0 ? estimatedPayoutRfi / entryFeeRfi : 0;

  return {
    projectedPoolRfi,
    estimatedPayoutRfi,
    multiplier,
    sharePercent: shareRatio * 100,
    isSoloWin: otherWinningWeight === 0,
    myWeight,
  };
}
