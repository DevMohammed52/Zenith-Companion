export const MARKET_SPIKE_MULTIPLIER = 3;
export const MARKET_SPIKE_MIN_DELTA = 25;
export const MARKET_SPIKE_MIN_RATIO = 1.5;

/**
 * Parses a positive finite number, clamping invalid or non-positive values to 0.
 * @param {unknown} value
 * @returns {number}
 */
export function asPositiveNumber(value) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Parses a non-negative finite number, clamping invalid or negative values to 0.
 * @param {unknown} value
 * @returns {number}
 */
export function asNonNegativeNumber(value) {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Exact unrounded median of positive numeric values (0 when empty).
 * @param {unknown[]} values
 * @returns {number}
 */
export function medianPositive(values) {
  const clean = values.map(asPositiveNumber).filter((value) => value > 0).sort((a, b) => a - b);
  if (clean.length === 0) return 0;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 === 0 ? (clean[mid - 1] + clean[mid]) / 2 : clean[mid];
}

/**
 * Exact unrounded median including zeroes (0 when empty).
 * @param {unknown[]} values
 * @returns {number}
 */
export function medianIncludingZero(values) {
  const clean = values.map(asNonNegativeNumber).sort((a, b) => a - b);
  if (clean.length === 0) return 0;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 === 0 ? (clean[mid - 1] + clean[mid]) / 2 : clean[mid];
}

/**
 * Integer-rounded median of finite numbers (null when empty) for exchange summary listings.
 * @param {unknown[]} values
 * @returns {number | null}
 */
export function medianRounded(values) {
  const sorted = values.filter((value) => typeof value === "number" && Number.isFinite(value)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[mid - 1] + sorted[mid]) / 2) : sorted[mid];
}

/**
 * Computes the price floor at which a sample is flagged as a market spike above an anchor.
 * @param {number} anchor
 * @returns {number}
 */
export function spikeThreshold(anchor) {
  return Math.max(
    anchor * MARKET_SPIKE_MULTIPLIER,
    anchor + Math.max(MARKET_SPIKE_MIN_DELTA, anchor * MARKET_SPIKE_MIN_RATIO),
  );
}

/**
 * Returns true when a trade average breaches the anchor spike threshold.
 * @param {number} value
 * @param {number} anchor
 * @returns {boolean}
 */
export function isMarketSpike(value, anchor) {
  return value > 0 && anchor > 0 && value >= spikeThreshold(anchor);
}
