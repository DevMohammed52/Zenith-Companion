"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { SeasonalHuntPage, SeasonalSpotSlot } from "@/lib/seasonal-hunt";
import { useSeasonalHunt } from "./SeasonalHuntContext";
import styles from "./SeasonalHunt.module.css";

interface SeasonalGiftSpotProps {
  page: SeasonalHuntPage;
  slot: SeasonalSpotSlot;
  className?: string;
}

const BURST_VECTORS = [
  { tx: "-24px", ty: "-20px", ice: false },
  { tx: "0px", ty: "-28px", ice: true },
  { tx: "24px", ty: "-20px", ice: false },
  { tx: "28px", ty: "0px", ice: true },
  { tx: "20px", ty: "22px", ice: false },
  { tx: "0px", ty: "26px", ice: true },
  { tx: "-20px", ty: "22px", ice: false },
  { tx: "-28px", ty: "0px", ice: true },
  { tx: "-13px", ty: "-24px", ice: true },
  { tx: "14px", ty: "-24px", ice: false },
] as const;

const PARCEL_PALETTES = [
  {
    box: "#1c3f63",
    boxShade: "#142f4b",
    lid: "#25527d",
    rim: "#bae6fd",
    ribbon: "#dc2626",
    bow: "#f43f5e",
    seal: "#fde68a",
  },
  {
    box: "#16433b",
    boxShade: "#10322c",
    lid: "#1e594e",
    rim: "#bbf7d0",
    ribbon: "#d97706",
    bow: "#f59e0b",
    seal: "#fef3c7",
  },
  {
    box: "#3b2349",
    boxShade: "#2a1735",
    lid: "#4f3063",
    rim: "#e0f2fe",
    ribbon: "#e11d48",
    bow: "#fb7185",
    seal: "#fde047",
  },
] as const;

/**
 * Renders one organic, spotable Yulewood relic parcel strictly inside the visitor's assigned
 * vertical and horizontal posture without occupying flex/grid layout flow.
 */
export function SeasonalGiftSpot({ page, slot, className }: SeasonalGiftSpotProps) {
  const { enabled, mounted, isDiscovered, getAssignedPosture, discoverPageParcel } = useSeasonalHunt();
  const [unwrapping, setUnwrapping] = useState(false);
  const [settled, setSettled] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const posture = getAssignedPosture(page);
  const shouldRender = enabled && mounted && !isDiscovered(page) && posture.slot === slot;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!shouldRender) return;
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setSettled(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSettled(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "40px 0px" },
    );

    observer.observe(node);
    const fallbackTimer = window.setTimeout(() => setSettled(true), 250);
    return () => {
      observer.disconnect();
      window.clearTimeout(fallbackTimer);
    };
  }, [shouldRender]);

  if (!shouldRender) return null;

  const palette = PARCEL_PALETTES[posture.wrapVariant] ?? PARCEL_PALETTES[0];

  const handleClick = () => {
    if (unwrapping) return;
    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    if (reducedMotion) {
      discoverPageParcel(page);
      return;
    }

    setUnwrapping(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      discoverPageParcel(page);
    }, 380);
  };

  const slotAnchorClass =
    slot === "header"
      ? posture.anchor === "left"
        ? styles.giftSlotHeaderLeft
        : posture.anchor === "center"
          ? styles.giftSlotHeaderCenter
          : styles.giftSlotHeaderRight
      : slot === "middle"
        ? posture.anchor === "left"
          ? styles.giftSlotMiddleLeft
          : posture.anchor === "center"
            ? styles.giftSlotMiddleCenter
            : styles.giftSlotMiddleRight
        : posture.anchor === "left"
          ? styles.giftSlotFooterLeft
          : posture.anchor === "center"
            ? styles.giftSlotFooterCenter
            : styles.giftSlotFooterRight;

  const wrapClasses = [
    styles.giftSpotWrap,
    settled ? styles.giftSpotSettled : styles.giftSpotPending,
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={wrapRef} className={`${styles.giftLedge} ${slotAnchorClass}`}>
      <span
        className={wrapClasses}
        style={{ "--parcel-tilt": `${posture.tiltDeg}deg` } as CSSProperties}
      >
        <button
          type="button"
          onClick={handleClick}
          className={unwrapping ? `${styles.giftSpotBtn} ${styles.giftSpotUnwrapping}` : styles.giftSpotBtn}
          aria-label="Unwrap hidden Yulewood relic seal"
          title="Unwrap Yulewood parcel"
          data-seasonal-gift={page}
          data-seasonal-slot={slot}
          data-seasonal-anchor={posture.anchor}
        >
          <span className={styles.giftAura} aria-hidden="true" />
          <svg
            className={styles.giftParcelSvg}
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            {/* Sculpted snow cushion resting directly under the parcel */}
            <path
              d="M4 28.5 C9 25.5 14 27 18 26.2 C22 25.4 27 26.2 32 28.5 C28 31.2 22 31.8 18 31.6 C14 31.8 8 31 4 28.5 Z"
              fill="#cbd5e1"
              fillOpacity="0.28"
            />
            <path
              d="M5.5 28 C10 26.4 14.5 27.6 18 26.9 C22 26.2 26.5 26.8 30.5 28"
              stroke="#e0f2fe"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeOpacity="0.7"
            />

            {/* Box base + subtle side shading + crisp snow-lip contrast */}
            <g className={styles.giftParcelBox}>
              <rect
                x="7"
                y="14"
                width="22"
                height="14.5"
                rx="2.6"
                fill={palette.box}
                stroke={palette.rim}
                strokeWidth="1.2"
              />
              <path
                d="M19.5 14.6 H26.8 C27.7 14.6 28.4 15.3 28.4 16.2 V26.3 C28.4 27.2 27.7 27.9 26.8 27.9 H19.5 V14.6 Z"
                fill={palette.boxShade}
                fillOpacity="0.52"
              />
              <rect x="16.2" y="14" width="3.6" height="14.5" fill={palette.ribbon} />
              <rect x="7" y="19.6" width="22" height="2.8" fill={palette.ribbon} />
            </g>

            {/* Separate animated lid + festive bow + shimmering gold seal */}
            <g className={styles.giftParcelLid}>
              <rect
                x="5.5"
                y="10"
                width="25"
                height="5.4"
                rx="1.8"
                fill={palette.lid}
                stroke={palette.rim}
                strokeWidth="1.2"
              />
              <rect x="16.2" y="10" width="3.6" height="5.4" fill={palette.ribbon} />
              <path
                d="M18 10.2 C14.6 5.2 9.6 5.8 10.8 9.2 C11.6 11 14.8 10.6 18 10.2 Z"
                fill={palette.bow}
                stroke="#fff1f2"
                strokeOpacity="0.4"
                strokeWidth="0.7"
              />
              <path
                d="M18 10.2 C21.4 5.2 26.4 5.8 25.2 9.2 C24.4 11 21.2 10.6 18 10.2 Z"
                fill={palette.bow}
                stroke="#fff1f2"
                strokeOpacity="0.4"
                strokeWidth="0.7"
              />
              <circle cx="18" cy="10.4" r="2.5" fill={palette.seal} className={styles.giftWaxSeal} />
            </g>

            {/* 4-point subtle twinkle star above ribbon so scrolling eyes still spot it */}
            <path
              className={styles.giftStarGlint}
              d="M29.5 4 L30.3 6.2 L32.5 7 L30.3 7.8 L29.5 10 L28.7 7.8 L26.5 7 L28.7 6.2 Z"
              fill="#fef08a"
            />
          </svg>

          {unwrapping && (
            <span className={styles.burstRing} aria-hidden="true">
              {BURST_VECTORS.map((vec, idx) => (
                <span
                  key={idx}
                  className={vec.ice ? `${styles.sparkDot} ${styles.sparkDotIce}` : styles.sparkDot}
                  style={{ "--tx": vec.tx, "--ty": vec.ty } as CSSProperties}
                />
              ))}
            </span>
          )}
        </button>
      </span>
    </div>
  );
}
