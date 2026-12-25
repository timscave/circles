/**
 * Where each mark of the picture stands: a simulation of forces over typed arrays. It was written for
 * the Graph view of Anydag, and so were the other marks of this folder.
 *
 * No page, no clock and no chance, so the same web always settles to the same picture. It runs only
 * when it is asked for a step: `host.ts` gives it its pace. Nothing is made anew in a tick.
 *
 * The forces in a tick: every link is a spring, whose strength is shared between its ends by how many
 * links each has; every two marks push each other away, by Barnes and Hut; two that are too near for
 * their names part at once; and everything is pulled to the middle. A velocity loses 40 % in a tick,
 * and the heat (`alpha`) falls from 1 to `ALPHA_MIN` in about 220 ticks.
 *
 * The tree. In each tick the marks are sorted along a Z-order curve by a radix sort of three passes and
 * copied in that order, and the quadtree is cut out of the sorted run: a cell is a range of it, numbered
 * depth first, with a `skip` to the cell after its subtree. Masses and centres come from sums over the
 * run, so a cell costs the same whatever it holds. A leaf holds up to `LEAF` marks. The size of a cell
 * is the box tight around its marks. The tree is walked once for each leaf, as a loop over the numbers
 * of the cells, and each mark of the leaf then takes the lists which that walk made.
 */

export interface SimGraph {
  /** How many marks. */
  n: number;
  /** Link k joins mark `src[k]` to mark `dst[k]`, and rests at `length[k]`. */
  src: Int32Array;
  dst: Int32Array;
  length: Float32Array;
  /** What each mark keeps free around its centre: two are never nearer than both of theirs. */
  room: Float32Array;
  /** Where each starts, x then y. Without it they start on a spiral, in their order. */
  pos?: Float32Array | null;
  /** How warm it starts, from 0 to 1. Hot when it is not said. */
  alpha?: number;
}

/** Below this heat, with nothing held, it is at rest. */
export const ALPHA_MIN = 0.001;
/** How much of the way to the wanted heat is gone in a tick: from 1 to `ALPHA_MIN` in 220. */
const ALPHA_DECAY = 1 - ALPHA_MIN ** (1 / 220);
/** How warm it stays while a mark is held. */
const ALPHA_HELD = 0.3;
/** What is left of a velocity after a tick. */
const VEL_KEEP = 0.6;
/** How hard two marks push each other: this much, and more for each with many links. */
const PUSH = 150;
const PUSH_LINKED = 60;
/** The pull to the middle. */
const GRAVITY = 0.06;
/** How much of what two marks lack in room each makes up for in a tick. */
const PART = 0.2;
/** The push of two that are nearer than 1 is softened, and beyond 1400 there is none. */
const DMIN2 = 1;
const DMAX2 = 1400 * 1400;
/** The θ² of Barnes and Hut: coarse while everything still moves far, finer once it settles. */
const THETA2_HOT = 1.69;
const THETA2_COLD = 0.81;
const THETA_SWITCH = 0.06;
/** Bits for each axis of the key along the curve, so the tree is at most this deep. */
const LEVELS = 15;
const SIDE = 1 << LEVELS;
/** The marks a leaf holds before it is cut. */
const LEAF = 16;
/** The spiral they start on: `r = SPIRAL_R·√(i + 0.5)`, at `i` golden angles. */
const SPIRAL_R = 34;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export interface Sim {
  readonly n: number;
  /** The heat now. */
  readonly alpha: number;
  /** The ticks since it was made. */
  readonly ticks: number;
  /** Whether a step would do anything: it is warm, or a mark is held. */
  readonly live: boolean;
  readonly held: boolean;
  /** Up to `most` ticks, fewer when it comes to rest first. Says how many. */
  step(most: number): number;
  /** The places, x then y, into `out`, which has room for them. */
  read(out: Float32Array): void;
  /** Holds mark `i` at a place, and everything warm, until `drop`. */
  pin(i: number, x: number, y: number): void;
  drop(): void;
}

/** Spread the low 15 bits of `v` to the even bits of the result. */
function spread(v: number): number {
  v = (v | (v << 8)) & 0x00ff00ff;
  v = (v | (v << 4)) & 0x0f0f0f0f;
  v = (v | (v << 2)) & 0x33333333;
  return (v | (v << 1)) & 0x55555555;
}

class ForceSim implements Sim {
  readonly n: number;
  private readonly m: number;
  alpha: number;
  private target = 0;
  ticks = 0;
  private pinned = -1;
  private pinX = 0;
  private pinY = 0;

  /** The marks in their own order: x, y, vx, vy side by side, so an end of a link is one read. */
  private readonly p: Float64Array;
  /** How hard each mark pushes. */
  private readonly str: Float64Array;

  /* Links. */
  private readonly ls: Int32Array;
  private readonly lt: Int32Array;
  /** The share of a link's pull its target takes: deg(src) / (deg(src) + deg(dst)). */
  private readonly lbias: Float64Array;
  private readonly llen: Float32Array;
  /** 1 / the smaller degree of the two ends. */
  private readonly lstr: Float64Array;
  private readonly room: Float32Array;
  /** The most room any two of them need, squared: a cell is one body only from beyond it. */
  private readonly apart2: number;

  /* The sort: keys and mark numbers, ping-ponged between A and B, and the order kept between ticks. */
  private order: Int32Array;
  private spare: Int32Array;
  private ka: Int32Array;
  private kb: Int32Array;
  private readonly count = new Int32Array(1024);
  /* The marks in curve order: position, repulsion, key; and prefix sums of mass and moment. */
  private readonly sx: Float64Array;
  private readonly sy: Float64Array;
  private readonly sw: Float64Array;
  private readonly pw: Float64Array;
  private readonly px: Float64Array;
  private readonly py: Float64Array;

  /* The tree: one cell per number, in depth-first order. A cell is a range of the sorted run. */
  private cap = 0;
  private cells = 0;
  private clo = new Int32Array(0);
  private chi = new Int32Array(0);
  /** The number of the cell after this one's subtree: a leaf's is its own plus one. */
  private cskip = new Int32Array(0);
  private cparent = new Int32Array(0);
  /** Centre of mass, and mass. */
  private cmx = new Float64Array(0);
  private cmy = new Float64Array(0);
  private cm = new Float64Array(0);
  /** The box tight around the cell's marks, and its longer side squared, for the opening test. */
  private cx0 = new Float64Array(0);
  private cy0 = new Float64Array(0);
  private cx1 = new Float64Array(0);
  private cy1 = new Float64Array(0);
  private cs2 = new Float64Array(0);
  /** One leaf's interaction lists: cells far enough to be one body (as centre and mass), and leaves near. */
  private fx = new Float64Array(0);
  private fy = new Float64Array(0);
  private fm = new Float64Array(0);
  private near = new Int32Array(0);
  /** The cells still to cut while the tree is built: range, depth, parent. Four a level is enough. */
  private readonly qlo = new Int32Array(4 * LEVELS + 8);
  private readonly qhi = new Int32Array(4 * LEVELS + 8);
  private readonly qd = new Int32Array(4 * LEVELS + 8);
  private readonly qp = new Int32Array(4 * LEVELS + 8);

  constructor(g: SimGraph) {
    const n = g.n;
    if (!Number.isInteger(n) || n < 0)
      throw new RangeError(`sim: n must be a whole number, got ${n}`);
    if (g.src.length !== g.dst.length) throw new RangeError("sim: src and dst differ in length");
    const m = g.src.length;
    for (let k = 0; k < m; k++) {
      const a = g.src[k]!;
      const b = g.dst[k]!;
      if (a < 0 || a >= n || b < 0 || b >= n)
        throw new RangeError(`sim: link ${k} joins ${a} and ${b}, outside 0..${n - 1}`);
    }
    if (g.pos && g.pos.length < 2 * n)
      throw new RangeError("sim: pos holds fewer than 2·n numbers");
    this.n = n;
    this.m = m;
    this.alpha = Math.min(1, Math.max(0, g.alpha ?? 1));

    this.p = new Float64Array(4 * n);
    for (let i = 0; i < n; i++) {
      if (g.pos) {
        this.p[4 * i] = g.pos[2 * i]!;
        this.p[4 * i + 1] = g.pos[2 * i + 1]!;
      } else {
        const r = SPIRAL_R * Math.sqrt(i + 0.5);
        const a = i * GOLDEN;
        this.p[4 * i] = r * Math.cos(a);
        this.p[4 * i + 1] = r * Math.sin(a);
      }
    }

    const deg = new Float64Array(n);
    this.ls = g.src;
    this.lt = g.dst;
    for (let k = 0; k < m; k++) {
      deg[g.src[k]!]!++;
      deg[g.dst[k]!]!++;
    }
    this.str = new Float64Array(n);
    for (let i = 0; i < n; i++) this.str[i] = PUSH + PUSH_LINKED * Math.sqrt(deg[i]!);
    this.lbias = new Float64Array(m);
    this.llen = g.length;
    this.room = g.room;
    const most = g.room.reduce((one, other) => Math.max(one, other), 0);
    this.apart2 = Math.max(DMIN2, 4 * most * most);
    this.lstr = new Float64Array(m);
    for (let k = 0; k < m; k++) {
      const a = deg[g.src[k]!]!;
      const b = deg[g.dst[k]!]!;
      /* A link from a mark to itself pulls on nothing. */
      this.lstr[k] = g.src[k]! === g.dst[k]! ? 0 : 1 / Math.min(a, b);
      this.lbias[k] = a / (a + b);
    }

    this.order = new Int32Array(n);
    for (let i = 0; i < n; i++) this.order[i] = i;
    this.spare = new Int32Array(n);
    this.ka = new Int32Array(n);
    this.kb = new Int32Array(n);
    this.sx = new Float64Array(n);
    this.sy = new Float64Array(n);
    this.sw = new Float64Array(n);
    this.pw = new Float64Array(n + 1);
    this.px = new Float64Array(n + 1);
    this.py = new Float64Array(n + 1);
    this.grow(Math.max(64, Math.ceil(n / 2)));
  }

  get live(): boolean {
    return this.n > 0 && (this.alpha >= ALPHA_MIN || this.target > 0);
  }

  get held(): boolean {
    return this.pinned >= 0;
  }

  step(most: number): number {
    let did = 0;
    while (did < most && this.live) {
      this.tick();
      did++;
    }
    return did;
  }

  read(out: Float32Array): void {
    const { n, p } = this;
    for (let i = 0; i < n; i++) {
      out[2 * i] = p[4 * i]!;
      out[2 * i + 1] = p[4 * i + 1]!;
    }
  }

  pin(i: number, x: number, y: number): void {
    if (!Number.isInteger(i) || i < 0 || i >= this.n || !Number.isFinite(x) || !Number.isFinite(y))
      return;
    this.pinned = i;
    this.pinX = x;
    this.pinY = y;
    this.target = ALPHA_HELD;
  }

  drop(): void {
    this.pinned = -1;
    this.target = 0;
  }

  private grow(want: number): void {
    const cap = Math.max(want, this.cap * 2);
    const keep = (a: Int32Array) => {
      const b = new Int32Array(cap);
      b.set(a);
      return b;
    };
    /* A grow can come mid-cut: what the cut has written is carried over; the rest is written after it. */
    this.clo = keep(this.clo);
    this.chi = keep(this.chi);
    this.cskip = keep(this.cskip);
    this.cparent = keep(this.cparent);
    const more = (a: Float64Array) => {
      const b = new Float64Array(cap);
      b.set(a);
      return b;
    };
    this.cmx = more(this.cmx);
    this.cmy = more(this.cmy);
    this.cm = more(this.cm);
    this.cx0 = more(this.cx0);
    this.cy0 = more(this.cy0);
    this.cx1 = more(this.cx1);
    this.cy1 = more(this.cy1);
    this.cs2 = new Float64Array(cap);
    this.fx = new Float64Array(cap);
    this.fy = new Float64Array(cap);
    this.fm = new Float64Array(cap);
    this.near = new Int32Array(cap);
    this.cap = cap;
  }

  private tick(): void {
    this.alpha += (this.target - this.alpha) * ALPHA_DECAY;
    this.ticks++;
    this.links();
    this.build();
    this.repel();
    const { n, p, pinned } = this;
    for (let i = 0; i < 4 * n; i += 4) {
      const vx = p[i + 2]! * VEL_KEEP;
      const vy = p[i + 3]! * VEL_KEEP;
      p[i + 2] = vx;
      p[i + 3] = vy;
      p[i]! += vx;
      p[i + 1]! += vy;
    }
    if (pinned >= 0) {
      p[4 * pinned] = this.pinX;
      p[4 * pinned + 1] = this.pinY;
      p[4 * pinned + 2] = 0;
      p[4 * pinned + 3] = 0;
    }
  }

  /** Each link pulls its ends towards its resting length, looking one step ahead (x + v). */
  private links(): void {
    const { m, p, ls, lt, llen, lstr, lbias, alpha } = this;
    for (let k = 0; k < m; k++) {
      const a = 4 * ls[k]!;
      const b = 4 * lt[k]!;
      let dx = p[b]! + p[b + 2]! - p[a]! - p[a + 2]!;
      let dy = p[b + 1]! + p[b + 3]! - p[a + 1]! - p[a + 3]!;
      if (dx === 0 && dy === 0) {
        dx = 0.001;
        dy = 0.001;
      }
      const d = Math.sqrt(dx * dx + dy * dy);
      const f = ((d - llen[k]!) / d) * alpha * lstr[k]!;
      dx *= f;
      dy *= f;
      const w = lbias[k]!;
      p[b + 2]! -= dx * w;
      p[b + 3]! -= dy * w;
      p[a + 2]! += dx * (1 - w);
      p[a + 3]! += dy * (1 - w);
    }
  }

  /** Sort the marks along the curve, copy them in that order, and cut the tree out of the run. */
  private build(): void {
    const { n, p, str, count } = this;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      const a = p[4 * i]!;
      const b = p[4 * i + 1]!;
      if (a < x0) x0 = a;
      if (a > x1) x1 = a;
      if (b < y0) y0 = b;
      if (b > y1) y1 = b;
    }
    /* A hair over the spread, so the farthest mark still quantises inside the box. */
    const rs = Math.max(x1 - x0, y1 - y0, 1) * 1.0001;
    const scale = SIDE / rs;

    /* Keys in the order the last tick sorted to, so the sort is stable against it and nearly sorted. */
    let ka = this.ka;
    let kb = this.kb;
    let ia = this.order;
    let ib = this.spare;
    for (let j = 0; j < n; j++) {
      const i = ia[j]!;
      ka[j] =
        spread(((p[4 * i]! - x0) * scale) | 0) | (spread(((p[4 * i + 1]! - y0) * scale) | 0) << 1);
    }
    /* A stable radix sort, three passes of ten bits over the 30-bit key, between A and B. */
    for (let shift = 0; shift < 2 * LEVELS; shift += 10) {
      count.fill(0);
      for (let j = 0; j < n; j++) count[(ka[j]! >> shift) & 1023]!++;
      let sum = 0;
      for (let d = 0; d < 1024; d++) {
        const c = count[d]!;
        count[d] = sum;
        sum += c;
      }
      for (let j = 0; j < n; j++) {
        const k = ka[j]!;
        const at = count[(k >> shift) & 1023]!++;
        kb[at] = k;
        ib[at] = ia[j]!;
      }
      const tk = ka;
      ka = kb;
      kb = tk;
      const ti = ia;
      ia = ib;
      ib = ti;
    }
    this.ka = ka;
    this.kb = kb;
    this.order = ia;
    this.spare = ib;
    const keys = ka;
    const sorted = ia;

    const { sx, sy, sw, pw, px, py } = this;
    let w = 0;
    let mx = 0;
    let my = 0;
    for (let j = 0; j < n; j++) {
      const i = sorted[j]!;
      const s = str[i]!;
      const a = p[4 * i]!;
      const b = p[4 * i + 1]!;
      sx[j] = a;
      sy[j] = b;
      sw[j] = s;
      /* Moments about the box's corner, so the sums stay small and the subtraction exact enough. */
      w += s;
      mx += s * (a - x0);
      my += s * (b - y0);
      pw[j + 1] = w;
      px[j + 1] = mx;
      py[j + 1] = my;
    }

    /* Cut the run into cells, depth first: a cell's children are pushed last quadrant first, so the
       first is popped next and a cell's number is its place in the walk. */
    const { qlo, qhi, qd, qp } = this;
    let cells = 0;
    let sp = 0;
    if (n > 0) {
      qlo[0] = 0;
      qhi[0] = n;
      qd[0] = 0;
      qp[0] = -1;
      sp = 1;
    }
    while (sp > 0) {
      sp--;
      const lo = qlo[sp]!;
      const hi = qhi[sp]!;
      const depth = qd[sp]!;
      if (cells === this.cap) this.grow(this.cap * 2);
      const c = cells++;
      const mass = pw[hi]! - pw[lo]!;
      this.clo[c] = lo;
      this.chi[c] = hi;
      this.cparent[c] = qp[sp]!;
      this.cskip[c] = 1;
      this.cm[c] = mass;
      this.cmx[c] = (px[hi]! - px[lo]!) / mass + x0;
      this.cmy[c] = (py[hi]! - py[lo]!) / mass + y0;
      /* A leaf: few enough marks, as deep as the key goes, or every mark in it on one key. */
      if (hi - lo <= LEAF || depth === LEVELS || keys[lo]! === keys[hi - 1]!) {
        let a0 = sx[lo]!;
        let a1 = a0;
        let b0 = sy[lo]!;
        let b1 = b0;
        for (let k = lo + 1; k < hi; k++) {
          const a = sx[k]!;
          const b = sy[k]!;
          if (a < a0) a0 = a;
          else if (a > a1) a1 = a;
          if (b < b0) b0 = b;
          else if (b > b1) b1 = b;
        }
        this.cx0[c] = a0;
        this.cy0[c] = b0;
        this.cx1[c] = a1;
        this.cy1[c] = b1;
        continue;
      }
      this.cx0[c] = Infinity;
      this.cy0[c] = Infinity;
      this.cx1[c] = -Infinity;
      this.cy1[c] = -Infinity;
      /* The run's quadrants at this depth are contiguous: find where each begins, push the last first. */
      const bit = 2 * (LEVELS - 1 - depth);
      let end = hi;
      for (let q = 3; q >= 0; q--) {
        let a = lo;
        if (q > 0) {
          let b = end;
          while (a < b) {
            const mid = (a + b) >> 1;
            if (((keys[mid]! >> bit) & 3) >= q) b = mid;
            else a = mid + 1;
          }
        }
        if (a < end) {
          qlo[sp] = a;
          qhi[sp] = end;
          qd[sp] = depth + 1;
          qp[sp] = c;
          sp++;
        }
        end = a;
      }
    }
    /* Children have higher numbers than their parent: walking down the numbers meets every child
       first, so each cell's box and subtree size are whole when its parent takes them in. */
    const { cskip, cparent, cx0, cy0, cx1, cy1, cs2 } = this;
    for (let c = cells - 1; c > 0; c--) {
      const p = cparent[c]!;
      cskip[p]! += cskip[c]!;
      if (cx0[c]! < cx0[p]!) cx0[p] = cx0[c]!;
      if (cy0[c]! < cy0[p]!) cy0[p] = cy0[c]!;
      if (cx1[c]! > cx1[p]!) cx1[p] = cx1[c]!;
      if (cy1[c]! > cy1[p]!) cy1[p] = cy1[c]!;
    }
    for (let c = 0; c < cells; c++) {
      cskip[c]! += c;
      const w = cx1[c]! - cx0[c]!;
      const h = cy1[c]! - cy0[c]!;
      cs2[c] = w > h ? w * w : h * h;
    }
    this.cells = cells;
  }

  /**
   * Repulsion by Barnes–Hut, and the pull to the centre. The tree is walked once per leaf, not once
   * per mark: a cell is one body for the whole leaf when it is far enough from the leaf's nearest
   * edge, a leaf near the leaf is kept, and a cell whose box is beyond the cut-off from the leaf's
   * is dropped with everything under it. Then each mark of the leaf takes the lists: the far bodies,
   * and each near leaf as one body if it is far enough from that mark, else mark by mark.
   *
   * A cell's size in the opening test is the box tight around its marks, not its quadrant: in the
   * sparse edge of a layout a quadrant is mostly empty, and its marks are as good as one body sooner.
   */
  private repel(): void {
    const { p, sx, sy, sw, cells, clo, chi, cskip, cmx, cmy, cm, cs2, cx0, cy0, cx1, cy1, order } =
      this;
    const { fx, fy, fm, near, room, apart2 } = this;
    const push = this.alpha;
    const centre = GRAVITY * this.alpha;
    const theta2 = this.alpha > THETA_SWITCH ? THETA2_HOT : THETA2_COLD;
    for (let l = 0; l < cells; l++) {
      if (cskip[l] !== l + 1) continue;
      const lo = clo[l]!;
      const hi = chi[l]!;
      const bx0 = cx0[l]!;
      const by0 = cy0[l]!;
      const bx1 = cx1[l]!;
      const by1 = cy1[l]!;
      let nf = 0;
      let nn = 0;
      let c = 0;
      while (c < cells) {
        const skip = cskip[c]!;
        const mx = cmx[c]!;
        const my = cmy[c]!;
        /* From the cell's centre of mass to the nearest point of the leaf's box. */
        const ex = mx < bx0 ? bx0 - mx : mx > bx1 ? mx - bx1 : 0;
        const ey = my < by0 ? by0 - my : my > by1 ? my - by1 : 0;
        const e2 = ex * ex + ey * ey;
        if (cs2[c]! < theta2 * e2 && e2 >= apart2) {
          fx[nf] = mx;
          fy[nf] = my;
          fm[nf] = cm[c]!;
          nf++;
          c = skip;
          continue;
        }
        /* From box to box: every mark under the cell is beyond the cut-off from every mark of the leaf. */
        const gx = cx0[c]! > bx1 ? cx0[c]! - bx1 : bx0 > cx1[c]! ? bx0 - cx1[c]! : 0;
        const gy = cy0[c]! > by1 ? cy0[c]! - by1 : by0 > cy1[c]! ? by0 - cy1[c]! : 0;
        if (gx * gx + gy * gy >= DMAX2) {
          c = skip;
          continue;
        }
        if (skip === c + 1) near[nn++] = c;
        c++;
      }
      for (let j = lo; j < hi; j++) {
        const xi = sx[j]!;
        const yi = sy[j]!;
        const free = room[order[j]!]!;
        let ax = 0;
        let ay = 0;
        /* What it moves to have its room. Whatever the heat, or it would not get it in the end. */
        let mx = 0;
        let my = 0;
        for (let q = 0; q < nf; q++) {
          const dx = fx[q]! - xi;
          const dy = fy[q]! - yi;
          const d2 = dx * dx + dy * dy;
          if (d2 < DMAX2) {
            const k = fm[q]! / d2;
            ax += dx * k;
            ay += dy * k;
          }
        }
        for (let q = 0; q < nn; q++) {
          const leaf = near[q]!;
          if (leaf !== l) {
            /* Far enough from this mark, if not from every mark of the leaf: one body. */
            const dx = cmx[leaf]! - xi;
            const dy = cmy[leaf]! - yi;
            const d2 = dx * dx + dy * dy;
            if (cs2[leaf]! < theta2 * d2 && d2 >= apart2) {
              if (d2 < DMAX2) {
                const k = cm[leaf]! / d2;
                ax += dx * k;
                ay += dy * k;
              }
              continue;
            }
          }
          for (let k = clo[leaf]!, end = chi[leaf]!; k < end; k++) {
            if (k === j) continue;
            let dx = sx[k]! - xi;
            let dy = sy[k]! - yi;
            let d2 = dx * dx + dy * dy;
            if (d2 >= DMAX2) continue;
            if (d2 < 1e-9) {
              /* Two marks in the same place: part them, one each way, along a direction of their own
                 taken from the pair. One shared direction lined every mark of a
                 pile up on it, each pushed by every other the same way: 1,000 marks in one place
                 flew 29,000 apart. Pairs pushing every which way mostly cancel. */
              const turn = (Math.min(j, k) * 7 + Math.max(j, k)) * GOLDEN;
              const way = j < k ? 1 : -1;
              dx = way * Math.cos(turn);
              dy = way * Math.sin(turn);
              d2 = DMIN2;
            }
            const want = free + room[order[k]!]!;
            if (d2 < want * want) {
              const d = Math.sqrt(d2);
              const part = (PART * (want - d)) / d;
              mx += dx * part;
              my += dy * part;
            }
            if (d2 < DMIN2) d2 = Math.sqrt(DMIN2 * d2);
            const f = sw[k]! / d2;
            ax += dx * f;
            ay += dy * f;
          }
        }
        const i = 4 * order[j]!;
        p[i + 2]! -= ax * push + p[i]! * centre + mx;
        p[i + 3]! -= ay * push + p[i + 1]! * centre + my;
      }
    }
  }
}

export const createSim = (graph: SimGraph): Sim => new ForceSim(graph);
