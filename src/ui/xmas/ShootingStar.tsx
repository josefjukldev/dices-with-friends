import { useEffect, useRef } from 'react';

const SPARK =
  '<svg viewBox="-8 -8 16 16" width="12" height="12" aria-hidden="true"><path d="M0-7Q.9-.9 7 0Q.9.9 0 7Q-.9.9-7 0Q-.9-.9 0-7Z" fill="#FFE9A8" stroke="#FFFFFF" stroke-width="1"/></svg>';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Speed profile: quick at the start, easing off towards the end, like a streak that burns out. */
const along = (p: number) => 1 - Math.pow(1 - p, 1.5);
const SAMPLES = 28;

/**
 * A golden shooting star that crosses the Christmas sky now and then. It flies a gentle arc (flat at first, steeper
 * later), its tail always trails straight behind it and shortens as it burns out, and it drops a few sparkles that
 * fade where it has been. Random place, size and gap each time; never under reduced motion or in a hidden tab.
 */
export function ShootingStar() {
  const sky = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = sky.current;
    if (!root || typeof root.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const head = root.firstElementChild as HTMLElement;
    const tail = head.querySelector('.ss-tail') as SVGElement;
    let timer = 0;
    const running: Animation[] = [];
    const sparks: HTMLElement[] = [];

    const pass = () => {
      const W = root.clientWidth;
      const H = root.clientHeight;
      if (document.hidden || W < 200 || H < 200) {
        timer = window.setTimeout(pass, 6000);
        return;
      }
      const right = Math.random() < 0.5;
      const x0 = right ? rand(-0.05, 0.3) * W : rand(0.7, 1.05) * W;
      const y0 = rand(0.02, 0.2) * H;
      const x1 = x0 + rand(0.5, 0.8) * W * (right ? 1 : -1);
      const y1 = y0 + rand(0.16, 0.34) * H;
      // quadratic curve; the control point keeps the start nearly level so the path bends down
      const cx = x0 + (x1 - x0) * 0.62;
      const cy = y0 + (y1 - y0) * 0.04;
      const at = (s: number) => {
        const u = 1 - s;
        return [u * u * x0 + 2 * u * s * cx + s * s * x1, u * u * y0 + 2 * u * s * cy + s * s * y1] as const;
      };
      const dur = rand(1500, 2300);
      const scale = rand(0.75, 1.15);
      const frames: Keyframe[] = [];
      for (let i = 0; i <= SAMPLES; i++) {
        const p = i / SAMPLES;
        const s = along(p);
        const [x, y] = at(s);
        const [xa, ya] = at(Math.min(1, s + 0.01));
        const [xb, yb] = at(Math.max(0, s - 0.01));
        const angle = (Math.atan2(ya - yb, xa - xb) * 180) / Math.PI;
        frames.push({
          offset: p,
          transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${angle.toFixed(1)}deg) scale(${scale})`,
          opacity: p < 0.08 ? p / 0.08 : p > 0.6 ? Math.max(0, (1 - p) / 0.4) : 1
        });
      }
      const flight = head.animate(frames, { duration: dur, easing: 'linear', fill: 'both' });
      const shrink = tail.animate([{ transform: 'scaleX(0.55)' }, { transform: 'scaleX(1)', offset: 0.3 }, { transform: 'scaleX(0.3)' }], {
        duration: dur,
        easing: 'ease-in-out',
        fill: 'both'
      });
      running.push(flight, shrink);
      for (const s of [0.28, 0.42, 0.56, 0.7]) {
        const spark = document.createElement('span');
        spark.className = 'ss-spark';
        spark.innerHTML = SPARK;
        const [sx, sy] = at(s);
        spark.style.left = `${(sx + rand(-8, 8)).toFixed(0)}px`;
        spark.style.top = `${(sy + rand(-8, 8)).toFixed(0)}px`;
        root.appendChild(spark);
        sparks.push(spark);
        const p = 1 - Math.pow(1 - s, 1 / 1.5); // when the head gets there
        const a = spark.animate(
          [
            { opacity: 0, transform: 'translateY(0) scale(0.3)' },
            { opacity: 1, transform: 'translateY(4px) scale(1)', offset: 0.25 },
            { opacity: 0, transform: 'translateY(18px) scale(0.2)' }
          ],
          { duration: rand(700, 1000), delay: p * dur, easing: 'ease-out', fill: 'both' }
        );
        a.onfinish = () => spark.remove();
        running.push(a);
      }
      flight.onfinish = () => {
        running.length = 0;
        timer = window.setTimeout(pass, rand(22000, 45000));
      };
    };
    timer = window.setTimeout(pass, rand(5000, 12000));
    return () => {
      window.clearTimeout(timer);
      for (const a of running) a.cancel();
      for (const s of sparks) s.remove();
    };
  }, []);

  return (
    <div className="shooting-sky" ref={sky} aria-hidden="true">
      <div className="ss">
        <svg viewBox="0 0 240 48" width="240" height="48">
          <defs>
            <linearGradient id="sst" gradientUnits="userSpaceOnUse" x1="226" y1="0" x2="0" y2="0">
              <stop offset="0" stopColor="#F6CF6B" />
              <stop offset="0.5" stopColor="#F6CF6B" stopOpacity="0.35" />
              <stop offset="1" stopColor="#F6CF6B" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="ssg">
              <stop offset="0" stopColor="#FFD36B" stopOpacity=".5" />
              <stop offset="1" stopColor="#FFD36B" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="ssh" cx=".35" cy=".35" r=".8">
              <stop offset="0" stopColor="#FFF2B8" />
              <stop offset="1" stopColor="#D4A64A" />
            </radialGradient>
          </defs>
          <g className="ss-tail">
            <path d="M226 16L4 23L4 25L226 32Z" fill="url(#sst)" />
            <path d="M216 24L70 24" stroke="url(#sst)" strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <circle cx="226" cy="24" r="22" fill="url(#ssg)" />
          <polygon
            points="226.0,9.0 229.7,18.9 240.3,19.4 232.0,25.9 234.8,36.1 226.0,30.3 217.2,36.1 220.0,25.9 211.7,19.4 222.3,18.9"
            fill="url(#ssh)"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
