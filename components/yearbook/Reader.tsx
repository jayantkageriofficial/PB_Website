import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize, Minimize, Volume2, VolumeX, X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import styles from "./Reader.module.css";

type ReaderProps = {
  pages: string[];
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
  const [turn, setTurn] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const touch = useRef(0);

  useEffect(() => {
    const media = window.matchMedia(wideScreen);
    const resize = () => setSpread(media.matches);
    const fullscreen = () => setFull(!!document.fullscreenElement);
    media.addEventListener("change", resize);
    document.addEventListener("fullscreenchange", fullscreen);
    return () => {
      media.removeEventListener("change", resize);
      document.removeEventListener("fullscreenchange", fullscreen);
    };
  }, []);

  // The front cover stands alone. Inside, even pages are on the left.
  const first = spread && page > 1 ? page - page % 2 : page;
  const last = spread && first > 1 ? Math.min(first + 1, pages.length) : first;
  const label = first === last ? `${first}` : `${first}–${last}`;

  function go(target: number) {
    if (target < 1 || target > pages.length || (target >= first && target <= last)) return;
    setTurn(target > last ? last : first);
    setPage(target);
    setZoom(false);
    if (sound && audio.current) {
      audio.current.currentTime = 0;
      void audio.current.play().catch(() => setSound(false));
    }
  }

  function previous() { go(first - 1); }
  function next() { go(last + 1); }

  function pageImage(number: number) {
    return (
      <Image src={`${pages[number - 1]}.webp`} alt={`Page ${number}`} width={1450} height={2052}
        unoptimized loading="eager" draggable={false} className="size-full" />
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
            <button className={control} aria-label={zoom ? "Zoom out" : "Zoom in"} onClick={() => setZoom(!zoom)}>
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
          <div className={styles.stage}
            onTouchStart={e => { touch.current = e.touches[0].clientX; }}
            onTouchEnd={e => {
              const delta = e.changedTouches[0].clientX - touch.current;
              if (zoom || Math.abs(delta) < 50) return;
              if (delta < 0) next();
              else previous();
            }}
          >
            <div key={first} className={styles.viewport} data-zoom={zoom}>
              <div className={styles.book} data-spread={first !== last}>
                {first === last ? (
                  <button tabIndex={-1} aria-label={first === 1 ? "Turn cover" : "Turn back"}
                    onClick={first === 1 ? next : previous}>{pageImage(first)}</button>
                ) : (
                  <>
                    <button tabIndex={-1} aria-label={`Page ${first}, turn back`} onClick={previous}>{pageImage(first)}</button>
                    <button tabIndex={-1} aria-label={`Page ${last}, turn forward`} onClick={next}>{pageImage(last)}</button>
                    {!zoom && turn > 1 && turn < pages.length && (
                      <div aria-hidden="true" className={styles.sheet} data-forward={turn < first}>
                        {pageImage(turn)}
                        {pageImage(turn < first ? first : last)}
                      </div>
                    )}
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
              onChange={e => go(e.currentTarget.valueAsNumber)}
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
