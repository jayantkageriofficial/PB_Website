import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, Maximize, Minimize, Volume2, VolumeX, X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { pageTurn, type BookPage } from "./pageTurn";
import styles from "./Reader.module.css";

type ReaderProps = {
  pages: BookPage[];
  start: number;
  onClose: () => void;
};

const wideScreen = "(min-width: 768px) and (min-aspect-ratio: 1/1)";
const control = "grid size-11 shrink-0 cursor-pointer place-items-center text-mist hover:text-pbgreen disabled:cursor-default disabled:opacity-30";

export default function Reader({ pages, start, onClose }: ReaderProps) {
  const [opener] = useState(() => document.activeElement);
  const [page, setPage] = useState(start);
  const [spread, setSpread] = useState(() => window.matchMedia(wideScreen).matches);
  const [zoom, setZoom] = useState(false);
  const [sound, setSound] = useState(false);
  const [full, setFull] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const motion = useRef<ReturnType<typeof pageTurn> | null>(null);
  const drag = useRef<{ x: number; width: number; target: number; distance: number } | null>(null);
  const nearby = useRef(new Map<string, HTMLImageElement>());
  const frame = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const media = window.matchMedia(wideScreen);
    const resize = () => {
      motion.current?.clear();
      drag.current = null;
      setSpread(media.matches);
    };
    const fullscreen = () => setFull(!!document.fullscreenElement);
    media.addEventListener("change", resize);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      motion.current?.clear();
      media.removeEventListener("change", resize);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, []);

  // The front cover stands alone. Inside, even pages are on the left.
  const spreadStart = (n: number) => spread && n > 1 ? n - n % 2 : n;
  const first = spreadStart(page);
  const last = spread && first > 1 ? Math.min(first + 1, pages.length) : first;
  const label = first === last ? `${first}` : `${first}–${last}`;

  useEffect(() => {
    window.history.replaceState(null, "", `#page-${page}`);
  }, [page]);

  // Keep only the adjacent spreads warm. Skip the visible pages, which load at normal priority.
  useEffect(() => {
    const step = spread ? 2 : 1;
    const neighbors = pages.slice(Math.max(0, first - step - 1), first - 1)
      .concat(pages.slice(last, last + step)).map(page => page.src);
    const images = nearby.current;
    for (const src of images.keys()) {
      if (!neighbors.includes(src)) images.delete(src);
    }
    for (const src of neighbors) {
      if (images.has(src)) continue;
      const image = new window.Image();
      image.fetchPriority = "low";
      image.src = src;
      images.set(src, image);
      // The thumbnail stays visible if a full-size image is slow or unavailable.
      void image.decode().catch(() => {});
    }
  }, [first, last, pages, spread]);

  function begin(target: number) {
    motion.current?.clear();
    if (layer.current && !zoom && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      motion.current = pageTurn(layer.current, pages, first, spreadStart(target), spread);
    } else {
      motion.current = null;
    }
  }

  function go(target: number, animate = true) {
    if (target < 1 || target > pages.length || target === page) return;
    if (target >= first && target <= last) {
      setPage(target);
      return;
    }
    const adjacent = target === first - 1 || target === last + 1;
    const turn = motion.current;
    if (!animate || !adjacent) {
      turn?.clear();
    } else if (turn?.active && turn.to === first && turn.from === spreadStart(target)) {
      // A quick second tap can close a half-open cover without jumping to the end.
      turn.settle(false);
    } else {
      if (drag.current?.target !== target) begin(target);
      motion.current?.settle(true);
    }
    drag.current = null;
    setPage(target);
    setZoom(false);
    if (sound && audio.current) {
      audio.current.currentTime = 0;
      void audio.current.play().catch(() => setSound(false));
    }
  }

  function previous() { go(first - 1); }
  function next() { go(last + 1); }

  function move(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || !event.isPrimary) return;
    const delta = event.clientX - gesture.x;
    if (!gesture.target) {
      if (Math.abs(delta) < 8) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      gesture.target = delta < 0 ? last + 1 : first - 1;
      if (gesture.target < 1 || gesture.target > pages.length) {
        drag.current = null;
        return;
      }
      begin(gesture.target);
    }
    gesture.distance = Math.max(0, delta * (gesture.target > last ? -1 : 1));
    motion.current?.seek(Math.min(1, gesture.distance / gesture.width));
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    // Capturing a touch on the stage releases the original image's implicit capture.
    if (event.type === "lostpointercapture" && event.target !== event.currentTarget) return;
    const gesture = drag.current;
    if (!gesture || !event.isPrimary) return;
    if (gesture.target) {
      if (event.type === "pointerup" && gesture.distance >= Math.min(72, gesture.width * .18)) {
        go(gesture.target);
      } else {
        motion.current?.settle(false);
      }
    }
    drag.current = null;
  }

  function tapPage(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const leftHalf = event.clientX < rect.left + rect.width / 2;
    if (first === pages.length || (first > 1 && leftHalf)) previous();
    else next();
  }

  function pageImage(number: number) {
    const { src, full, thumbnail } = pages[number - 1];
    const preview = zoom && src !== full ? src : thumbnail;
    return (
      <Image key={number} src={zoom ? full : src} alt={`Page ${number}`} width={1450} height={2052}
        unoptimized loading="eager" draggable={false} className="size-full bg-cover"
        style={{ backgroundImage: `url("${preview}")` }} />
    );
  }

  return (
    <Dialog defaultOpen onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        onCloseAutoFocus={event => {
          if (opener instanceof HTMLElement) {
            event.preventDefault();
            opener.focus({ preventScroll: true });
          }
        }}
        className="h-dvh max-w-none gap-0 rounded-none bg-ink p-0 text-white sm:max-w-none"
        onKeyDown={event => {
          if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          if (event.key === "ArrowRight") next();
          if (event.key === "ArrowLeft") previous();
          if (event.key === "Home") go(1);
          if (event.key === "End") go(pages.length);
        }}
      >
        <div ref={frame} data-lenis-prevent className={styles.reader}>
          <div className="flex items-center border-b border-rule px-3 sm:px-6">
            <DialogTitle className="mr-auto text-sm tracking-tight sm:text-base">Yearbook 2026</DialogTitle>
            <button className={control} aria-label="Page-turn sound" aria-pressed={sound} onClick={() => setSound(!sound)}>
              {sound ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
            <audio ref={audio} src="/yearbook/turn.wav" preload="none" />
            <button className={control} aria-label={zoom ? "Zoom out" : "Zoom in"} onClick={() => {
                motion.current?.clear();
                setZoom(!zoom);
              }}>
              {zoom ? <ZoomOut size={19} /> : <ZoomIn size={19} />}
            </button>
            {document.fullscreenEnabled && (
              <button className={control} aria-label={full ? "Exit full screen" : "Full screen"}
                onClick={() => full ? document.exitFullscreen() : frame.current?.requestFullscreen()}>
                {full ? <Minimize size={18} /> : <Maximize size={18} />}
              </button>
            )}
            <DialogClose aria-label="Close yearbook" className={control}><X size={22} /></DialogClose>
          </div>
          <div
            className={styles.stage}
            onPointerDown={event => {
              if (zoom || !event.isPrimary || event.button !== 0 || !layer.current) return;
              drag.current = { x: event.clientX, width: layer.current.clientWidth, target: 0, distance: 0 };
            }}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={release}
            onLostPointerCapture={release}
          >
            <div className={styles.viewport} data-zoom={zoom} data-wide={spread}>
              <div ref={layer} aria-hidden="true" className={styles.turn} />
              <div className={styles.book} data-spread={first !== last}>
                {first === last ? (
                  <button tabIndex={-1} aria-label={first === 1 ? "Turn cover" : "Turn page"}
                    onClick={tapPage}>{pageImage(first)}</button>
                ) : (
                  <>
                    <button tabIndex={-1} aria-label={`Page ${first}, turn back`} onClick={previous}>{pageImage(first)}</button>
                    <button tabIndex={-1} aria-label={`Page ${last}, turn forward`} onClick={next}>{pageImage(last)}</button>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-center gap-3 border-t border-rule px-3 text-sm sm:gap-6">
            <button aria-label="Previous page" disabled={first === 1} className={control} onClick={previous}>
              <ChevronLeft size={23} />
            </button>
            <span aria-live="polite" className="min-w-20 text-center tabular-nums">
              {label} <span className="text-mist">/ {pages.length}</span>
            </span>
            <input type="range" aria-label="Go to page" min={1} max={pages.length} value={page}
              onChange={e => go(e.currentTarget.valueAsNumber, false)}
              className="h-10 w-1/3 max-w-sm cursor-pointer accent-pbgreen" />
            <button aria-label="Next page" disabled={last === pages.length} className={control} onClick={next}>
              <ChevronRight size={23} />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
