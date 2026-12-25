/**
 * What draws the marks and the links: WebGL2, with no library.
 *
 * The places are in a texture, and every mark and every end of a link looks its own up there by its
 * number. So a step of the simulation is one small upload, and moving or zooming is none at all.
 *
 * A link is a quad, widened and smoothed in the shaders, since the context smooths nothing. A mark is a
 * point drawn as a disc or a square, with a little paper around it, so that a link stops short of it.
 *
 * What steps back is mixed with the paper, by a byte for each mark and each link. Nothing is see-through.
 */

/** The places in a row of the texture. */
const ROW = 1024;
const rowsFor = (n: number): number => Math.max(1, Math.ceil(n / ROW));
/** How many numbers the places of `n` marks take, with the end of the last row. */
export const placesFor = (n: number): number => 2 * ROW * rowsFor(n);

/** There is no WebGL2 on this machine. */
export class NoWebGL extends Error {}

/** A colour, each part from 0 to 255. */
export type Colour = readonly [red: number, green: number, blue: number];

export interface Paint {
  readonly paper: Colour;
  readonly ink: Colour;
  readonly link: Colour;
}

/** How a mark is drawn. */
export interface MarkLook {
  /** Half of its width, in px at zoom 1. */
  readonly radius: number;
  readonly isSquare: boolean;
  readonly fill: Colour;
  /** Along its edge. */
  readonly line: Colour | undefined;
}

/** The sizes of what is around a mark and of a link, in px at any zoom. */
export const SIZES = {
  /** A mark is never smaller than this, from its middle. */
  least: 3,
  gap: 1.5,
  line: 1.5,
  ringFrom: 4,
  ring: 2,
  link: 1,
  linkLit: 1.5,
  linkPointed: 2.5,
  dot: 1.25,
  dotEvery: 4.5,
} as const;

/** How much of the paper there is in what steps back. */
export const BACK = 0.6;

/** What a frame is drawn with. */
export interface Frame {
  /** In px, and how many the screen has for each. */
  readonly w: number;
  readonly h: number;
  readonly dpr: number;
  readonly z: number;
  readonly x: number;
  readonly y: number;
  /** How much larger a mark is at this zoom. */
  readonly scale: number;
}

const COMMON = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uPlaces;
uniform vec2 uScale;
uniform vec2 uOffset;
uniform float uDpr;
vec2 at(int i) { return texelFetch(uPlaces, ivec2(i % ${ROW}, i / ${ROW}), 0).rg; }
`;

/** To the shaders, which take a whole number for something else. */
const px = (size: number) => `${size.toFixed(2)} * uDpr`;

const MARK_VERTEX = `${COMMON}
in float aRadius;
in float aSquare;
in vec4 aFill;
in vec4 aLine;
in vec2 aState;
uniform float uMark;
out vec4 vFill;
out vec4 vLine;
out float vSquare;
out float vRadius;
out float vSize;
out float vBack;
out float vRing;
void main() {
  gl_Position = vec4(at(gl_VertexID) * uScale + uOffset, 0.0, 1.0);
  vRadius = max(aRadius * uMark, ${SIZES.least.toFixed(1)}) * uDpr;
  vRing = aState.y;
  float around = mix(${px(SIZES.gap)}, ${px(SIZES.ringFrom + SIZES.ring + SIZES.gap)}, step(0.5, vRing));
  vSize = 2.0 * (vRadius + around) + 2.0;
  gl_PointSize = vSize;
  vFill = aFill;
  vLine = aLine;
  vSquare = aSquare;
  vBack = aState.x * ${BACK};
}`;

const MARK_FRAGMENT = `#version 300 es
precision highp float;
in vec4 vFill;
in vec4 vLine;
in float vSquare;
in float vRadius;
in float vSize;
in float vBack;
in float vRing;
uniform float uDpr;
uniform vec3 uPaper;
uniform vec3 uInk;
out vec4 colour;
float within(float edge) { return clamp(edge + 0.5, 0.0, 1.0); }
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vSize;
  // From the edge of the mark: below zero inside of it.
  float corner = vRadius * 0.56;
  vec2 q = abs(p) - vRadius + corner;
  float square = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
  float d = mix(length(p) - vRadius, square, vSquare);
  float ringed = step(0.5, vRing);
  float ringFrom = ${px(SIZES.ringFrom)};
  float ringTo = ringFrom + ${px(SIZES.ring)};
  float paper = within(mix(0.0, ringTo, ringed) + ${px(SIZES.gap)} - d);
  vec3 c = mix(uPaper, uInk, ringed * within(d - ringFrom) * within(ringTo - d));
  float line = vLine.a * within(d + ${px(SIZES.line)});
  vec3 body = mix(mix(vFill.rgb, vLine.rgb, line), uPaper, vBack);
  c = mix(c, body, within(-d));
  colour = vec4(c, 1.0) * paper;
}`;

const LINK_VERTEX = `${COMMON}
in ivec2 aEnds;
in float aDotted;
in vec2 aState;
uniform vec2 uHalf;
uniform float uPass;
uniform vec3 uLink;
uniform vec3 uInk;
uniform vec3 uPaper;
out vec3 vColour;
out float vSide;
out float vAlong;
out float vWidth;
out float vDotted;
void main() {
  float lit = step(0.25, aState.y);
  // The ones in ink are drawn after the others, and over them.
  if (lit != uPass) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 a = (at(aEnds.x) * uScale + uOffset) * uHalf;
  vec2 b = (at(aEnds.y) * uScale + uOffset) * uHalf;
  float len = max(length(b - a), 0.0001);
  vec2 along = (b - a) / len;
  float side = float(gl_VertexID & 1) * 2.0 - 1.0;
  float end = float(gl_VertexID >> 1);
  vDotted = aDotted;
  float more = mix(0.0, ${px(SIZES.linkLit - SIZES.link)}, lit)
    + step(0.75, aState.y) * ${px(SIZES.linkPointed - SIZES.linkLit)};
  vWidth = mix(${px(SIZES.link)}, ${px(SIZES.dot)}, aDotted) + more;
  float half_ = vWidth * 0.5 + 1.0;
  vec2 p = mix(a, b, end) + vec2(-along.y, along.x) * side * half_;
  gl_Position = vec4(p / uHalf, 0.0, 1.0);
  vSide = side * half_;
  vAlong = end * len;
  vColour = mix(mix(uLink, uInk, lit), uPaper, aState.x * ${BACK});
}`;

const LINK_FRAGMENT = `#version 300 es
precision highp float;
in vec3 vColour;
in float vSide;
in float vAlong;
in float vWidth;
in float vDotted;
uniform float uDpr;
out vec4 colour;
void main() {
  float every = ${px(SIZES.dotEvery)};
  float from = mix(abs(vSide), length(vec2(mod(vAlong, every) - every * 0.5, vSide)), vDotted);
  colour = vec4(vColour, 1.0) * clamp(vWidth * 0.5 + 0.5 - from, 0.0, 1.0);
}`;

type Uniforms = Readonly<Record<string, WebGLUniformLocation | null>>;
interface Program {
  readonly program: WebGLProgram;
  readonly at: Uniforms;
}

const unit = (colour: Colour) => colour.map((part) => part / 255);

export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly marks: Program;
  private readonly links: Program;
  private readonly places: WebGLTexture;
  private readonly markArray: WebGLVertexArrayObject;
  private readonly linkArray: WebGLVertexArrayObject;
  private readonly buffers: Record<"looks" | "markStates" | "ends" | "linkStates", WebGLBuffer>;
  private n = 0;
  private m = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      depth: false,
      powerPreference: "low-power",
    });
    if (!gl) throw new NoWebGL();
    this.gl = gl;
    this.marks = this.program(MARK_VERTEX, MARK_FRAGMENT);
    this.links = this.program(LINK_VERTEX, LINK_FRAGMENT);
    this.places = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.places);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) {
      gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST);
    }
    this.buffers = {
      looks: gl.createBuffer(),
      markStates: gl.createBuffer(),
      ends: gl.createBuffer(),
      linkStates: gl.createBuffer(),
    };
    this.markArray = this.markAttributes();
    this.linkArray = this.linkAttributes();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Whether the machine took it away. It comes back with an event. */
  get isLost(): boolean {
    return this.gl.isContextLost();
  }

  private program(vertex: string, fragment: string): Program {
    const { gl } = this;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type);
      if (!shader) throw new NoWebGL();
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new NoWebGL(gl.getShaderInfoLog(shader) ?? undefined);
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new NoWebGL(gl.getProgramInfoLog(program) ?? undefined);
    }
    const at: Record<string, WebGLUniformLocation | null> = {};
    const count: number = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(program, i)?.name ?? "";
      at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  /** Bytes as numbers from 0 to 1. */
  private bytes(of: Program, name: string, size: number, stride: number, offset: number) {
    const { gl } = this;
    const at = gl.getAttribLocation(of.program, name);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, size, gl.UNSIGNED_BYTE, true, stride, offset);
    return at;
  }

  private markAttributes(): WebGLVertexArrayObject {
    const { gl, marks, buffers } = this;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.looks);
    const radius = gl.getAttribLocation(marks.program, "aRadius");
    gl.enableVertexAttribArray(radius);
    gl.vertexAttribPointer(radius, 1, gl.FLOAT, false, LOOK, 0);
    this.bytes(marks, "aFill", 4, LOOK, 4);
    this.bytes(marks, "aLine", 4, LOOK, 8);
    this.bytes(marks, "aSquare", 1, LOOK, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.markStates);
    this.bytes(marks, "aState", 2, 2, 0);
    gl.bindVertexArray(null);
    return array;
  }

  private linkAttributes(): WebGLVertexArrayObject {
    const { gl, links, buffers } = this;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.ends);
    const ends = gl.getAttribLocation(links.program, "aEnds");
    gl.enableVertexAttribArray(ends);
    gl.vertexAttribIPointer(ends, 2, gl.INT, ENDS, 0);
    const dotted = this.bytes(links, "aDotted", 1, ENDS, 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers.linkStates);
    const state = this.bytes(links, "aState", 2, 2, 0);
    for (const at of [ends, dotted, state]) gl.vertexAttribDivisor(at, 1);
    gl.bindVertexArray(null);
    return array;
  }

  private fill(buffer: WebGLBuffer, data: AllowSharedBufferSource, usage: number) {
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, buffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, data, usage);
  }

  /** Another web. The places and the states follow. */
  web(n: number, src: Int32Array, dst: Int32Array, isDotted: (link: number) => boolean) {
    const { gl } = this;
    this.n = n;
    this.m = src.length;
    const ends = new Int32Array(3 * this.m);
    const bytes = new Uint8Array(ends.buffer);
    for (let k = 0; k < this.m; k++) {
      ends[3 * k] = src[k]!;
      ends[3 * k + 1] = dst[k]!;
      bytes[ENDS * k + 8] = isDotted(k) ? 255 : 0;
    }
    this.fill(this.buffers.ends, ends, gl.STATIC_DRAW);
    gl.bindTexture(gl.TEXTURE_2D, this.places);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, ROW, rowsFor(n), 0, gl.RG, gl.FLOAT, null);
  }

  looks(all: readonly MarkLook[]) {
    const bytes = new Uint8Array(LOOK * all.length);
    const numbers = new Float32Array(bytes.buffer);
    all.forEach(({ radius, isSquare, fill, line }, i) => {
      numbers[(LOOK / 4) * i] = radius;
      bytes.set([...fill, 255], LOOK * i + 4);
      if (line) bytes.set([...line, 255], LOOK * i + 8);
      bytes[LOOK * i + 12] = isSquare ? 255 : 0;
    });
    this.fill(this.buffers.looks, bytes, this.gl.STATIC_DRAW);
  }

  /** As long as `placesFor` says. */
  move(places: Float32Array) {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.places);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ROW, rowsFor(this.n), gl.RG, gl.FLOAT, places);
  }

  /**
   * Two bytes for each. How far it steps back is the first, and the second is the ring of a mark, or
   * the ink of a link: 128 lit, 255 also thicker.
   */
  states(marks: Uint8Array, links: Uint8Array) {
    this.fill(this.buffers.markStates, marks, this.gl.DYNAMIC_DRAW);
    this.fill(this.buffers.linkStates, links, this.gl.DYNAMIC_DRAW);
  }

  draw({ w, h, dpr, z, x, y, scale }: Frame, { paper, ink, link }: Paint) {
    const { gl, canvas, marks, links } = this;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.n === 0) return;
    gl.bindTexture(gl.TEXTURE_2D, this.places);
    const use = ({ program, at }: Program) => {
      gl.useProgram(program);
      gl.uniform2f(at.uScale!, (2 * z) / w, (-2 * z) / h);
      gl.uniform2f(at.uOffset!, (2 * x) / w - 1, 1 - (2 * y) / h);
      gl.uniform1f(at.uDpr!, dpr);
      gl.uniform3fv(at.uPaper!, unit(paper));
      gl.uniform3fv(at.uInk!, unit(ink));
    };
    if (this.m > 0) {
      use(links);
      gl.uniform2f(links.at.uHalf!, canvas.width / 2, canvas.height / 2);
      gl.uniform3fv(links.at.uLink!, unit(link));
      gl.bindVertexArray(this.linkArray);
      for (const pass of [0, 1]) {
        gl.uniform1f(links.at.uPass!, pass);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.m);
      }
    }
    use(marks);
    gl.uniform1f(marks.at.uMark!, scale);
    gl.bindVertexArray(this.markArray);
    gl.drawArrays(gl.POINTS, 0, this.n);
    gl.bindVertexArray(null);
  }

  /** Gives the context back, and all it holds. */
  end() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

/** The bytes of a mark's look: its radius, two colours and its shape. */
const LOOK = 16;
/** The bytes of a link: its two ends and whether it is dotted. */
const ENDS = 12;
