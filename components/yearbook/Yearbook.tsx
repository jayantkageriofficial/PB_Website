"use client";

import Image from "next/image";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Download } from "lucide-react";
import styles from "./Yearbook.module.css";

const loadReader = () => import("./Reader");
const Reader = dynamic(loadReader, { ssr: false });
const pages = Array.from({ length: 20 }, (_, i) => {
  const base = `/yearbook/${i + 1}`;
  const full = `${base}.webp`;
  return { src: i === 0 ? "/yearbook/cover.webp" : full, full, thumbnail: `${base}-sm.webp` };
});
const pdf = "/yearbook/pointblank-yearbook-2026.pdf";

export default function Yearbook() {
  const [start, setStart] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function readLink() {
      const n = Number(/^#page-([1-9]\d*)$/.exec(window.location.hash)?.[1]);
      setStart(n <= pages.length ? n : null);
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  function close() {
    setStart(null);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  function browse(direction: number) {
    const row = strip.current;
    if (row) row.scrollBy({ left: direction * row.clientWidth, behavior: "smooth" });
  }

  return (
    <main>
      <header className="bg-ink text-white">
        <div className="wrap">
          <div className="grid items-center gap-14 border-b border-rule pb-14 pt-14 md:grid-cols-[1.1fr_1fr] md:gap-10 md:pb-16 md:pt-20">
            <div>
              <h1 className="title-page">Yearbook 2026</h1>
              <p className="mt-5 max-w-[49ch] text-[17px] leading-relaxed text-mist">
                Meet the Class of 2026 and revisit a year of talks, hackathons, and open source at Point Blank.
              </p>
              <div className={styles.actions}>
                <button onPointerEnter={loadReader} onFocus={loadReader}
                  onClick={() => setStart(1)} className="btn btn-green">
                  <BookOpen size={18} /> Read yearbook
                </button>
                <a href={pdf} download className="btn btn-line">
                  <Download size={17} /> Download PDF
                </a>
              </div>
            </div>
            <button className={styles.cover} aria-label="Open yearbook cover"
              onPointerEnter={loadReader} onFocus={loadReader} onClick={() => setStart(1)}>
              <Image
                src={pages[0].src}
                alt="Point Blank Yearbook 2026 cover"
                width={760}
                height={1076}
                unoptimized
                loading="eager"
                fetchPriority="high"
                draggable={false}
              />
            </button>
          </div>
        </div>
      </header>

      <section aria-labelledby="browse-pages" className="wrap pb-16 pt-8 md:pb-24 md:pt-10">
        <div className="mb-6 flex items-center justify-between">
          <h2 id="browse-pages" className="title-section">Browse pages</h2>
          <div className="flex gap-2">
            <button className={styles.arrow} aria-label="Scroll pages left" onClick={() => browse(-1)}>
              <ArrowLeft size={19} />
            </button>
            <button className={styles.arrow} aria-label="Scroll pages right" onClick={() => browse(1)}>
              <ArrowRight size={19} />
            </button>
          </div>
        </div>
        <div ref={strip} className={styles.strip} data-lenis-prevent>
          {pages.map(({ thumbnail }, i) => (
            <button key={thumbnail} onClick={() => setStart(i + 1)} aria-label={`Open page ${i + 1}`}
              className="group cursor-pointer snap-start text-center text-xs tabular-nums text-mist hover:text-pbgreen">
              <Image src={thumbnail} alt="" unoptimized width={260} height={368}
                className="mb-3 w-full border border-white/15 transition-colors group-hover:border-pbgreen" />
              {i + 1}
            </button>
          ))}
        </div>
      </section>
      {start !== null && <Reader key={start} pages={pages} start={start} onClose={close} />}
    </main>
  );
}
