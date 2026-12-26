import gsap from "gsap/gsap-core";
import styles from "./Reader.module.css";

export type BookPage = { src: string; full: string; thumbnail: string };

// A turn is reversible. Always build the book in reading order, then run it
// backwards for a previous-page gesture. The spine is x=0 in this layer.
export function pageTurn(layer: HTMLElement, pages: BookPage[], from: number, to: number, spread: boolean) {
  const reverse = from > to;
  const before = Math.min(from, to);
  const after = Math.max(from, to);
  const front = spread && before > 1 ? before + 1 : before;
  const cover = before === 1 || after === pages.length;
  const duration = cover ? .66 : .52;
  const pageWidth = layer.getBoundingClientRect().width;

  function panel(parent: HTMLElement, className: string, page?: number) {
    const node = document.createElement("div");
    node.className = className;
    if (page) {
      const { src, thumbnail } = pages[page - 1];
      node.style.backgroundImage = `url("${src}"), url("${thumbnail}")`;
    }
    parent.appendChild(node);
    return node;
  }

  const spine = panel(layer, styles.spine);
  if (spread && before > 1) panel(spine, styles.left, before);
  if (!spread || after < pages.length) panel(spine, styles.right, spread ? after + 1 : after);

  // Keep the closed book centered while the spine travels half a page.
  const offset = (page: number) => {
    if (!spread || page === 1) return -50;
    return page === pages.length ? 50 : 0;
  };
  const closed = offset(before);
  const travel = offset(after) - closed;
  const shadow = panel(spine, styles.shadow);

  // A rigid cover rotates as one piece. For paper, each strip starts at the previous edge.
  const count = cover ? 1 : spread ? 10 : 6;
  const width = pageWidth / count;
  const strips: HTMLElement[] = [];
  for (let i = 0; i < count; i++) {
    const strip = panel(spine, styles.slice);
    strip.style.width = `calc(${100 / count}% + ${i === count - 1 ? 0 : 0.6}px)`;
    const face = panel(strip, styles.face, front);
    face.style.backgroundPositionX = `calc(-1 * var(--width) * ${i / count})`;
    if (spread) {
      const back = panel(strip, styles.back, after);
      back.style.backgroundPositionX = `calc(-1 * var(--width) * ${1 - (i + 1) / count})`;
    }
    strips.push(strip);
  }

  const state = { progress: reverse ? 1 : 0 };
  function draw() {
    const t = state.progress;
    const lift = Math.sin(t * Math.PI);
    spine.style.transform = `translate3d(${closed + travel * t}%, 0, ${-pageWidth * .6 * lift}px)`;
    shadow.style.transform = `scaleX(${Math.cos(t * Math.PI)})`;
    shadow.style.opacity = String(.5 * lift * (spread ? 1 : 1 - t));
    let x = 0;
    let z = 0;
    for (let i = 0; i < count; i++) {
      const curl = cover ? 0 : .58 * lift * (.5 - i / (count - 1));
      const angle = t * (spread ? Math.PI : Math.PI * .57) + curl;
      strips[i].style.transform = `translate3d(${x}px,0,${z}px) rotateY(${-angle}rad)`;
      x += width * Math.cos(angle);
      z += width * Math.sin(angle);
    }
  }

  draw();
  let tween: ReturnType<typeof gsap.to> | undefined;
  function clear() {
    tween?.kill();
    spine.remove();
  }

  return {
    from,
    to,
    get active() { return spine.isConnected; },
    clear,
    seek(progress: number) {
      state.progress = reverse ? 1 - progress : progress;
      draw();
    },
    settle(commit: boolean) {
      const end = commit === reverse ? 0 : 1;
      const distance = Math.abs(end - state.progress);
      if (distance === 0) return clear();
      tween?.kill();
      tween = gsap.to(state, {
        progress: end,
        duration: Math.max(.12, duration * distance),
        ease: distance === 1 ? "power2.inOut" : "power2.out",
        onUpdate: draw,
        onComplete: clear,
      });
    },
  };
}
