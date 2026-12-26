"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Download } from "lucide-react";
import Reader from "./Reader";
import styles from "./Yearbook.module.css";

const pages = Array.from({ length: 20 }, (_, i) => `/yearbook/${i + 1}`);
const pdf = "/yearbook/pointblank-yearbook-2026.pdf";

export default function Yearbook() {
  const [start, setStart] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);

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
                <button onClick={() => setStart(1)} className="btn btn-green">
                  <BookOpen size={18} /> Read yearbook
                </button>
                <a href={pdf} download className="btn btn-line">
                  <Download size={17} /> Download PDF
                </a>
              </div>
            </div>
            <button className={styles.cover} aria-label="Open yearbook cover" onClick={() => setStart(1)}>
              <Image
                src={`${pages[0]}.webp`}
                alt="Point Blank Yearbook 2026 cover"
                width={1200}
                height={1699}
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
          {pages.map((src, i) => (
            <button key={src} onClick={() => setStart(i + 1)} aria-label={`Open page ${i + 1}`}
              className="group cursor-pointer snap-start text-center text-xs tabular-nums text-mist hover:text-pbgreen">
              <Image src={`${src}-sm.webp`} alt="" unoptimized width={340} height={481}
                className="mb-3 w-full border border-white/15 transition-colors group-hover:border-pbgreen" />
              {String(i + 1).padStart(2, "0")}
            </button>
          ))}
        </div>
      </section>
      {start !== null && <Reader pages={pages} start={start} onClose={() => setStart(null)} />}
    </main>
  );
}
