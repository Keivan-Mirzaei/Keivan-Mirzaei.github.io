// Public declarations for the browser modules. The offline script uses the
// same types via math-widgets.d.ts. No TypeScript runtime is required.
import type { Drawings, PointGroup } from './drawings.mjs';
import type { MathObject, MathFreePoint, MathMatrix } from './models.mjs';
import type { Attachments } from './attachments.mjs';
export * from './models.mjs';
export type * from './attachments.mjs';
export type * from './drawings.mjs';

export interface Binding<T> { value: T }
export type Live<T> = T | { readonly value: T } | (() => T);
export interface Styleable {
  /** Add one or more CSS ::part names and return the original handle. */
  class(...names: [string, ...string[]]): this;
}

export interface Timing {
  duration?: number;
  delay?: number;
  ease?: 'smooth' | 'linear' | 'easeIn' | 'easeOut';
}
export interface GroupTiming extends Timing { stagger?: number }
declare const command: unique symbol;
export type Move = { readonly [command]: 'move' };
type Wait = { readonly [command]: 'wait' };
type Moves = Move | readonly Moves[] | (() => Moves);
type SequenceStep = Moves | Wait | readonly [...Moves[], GroupTiming] | (() => SequenceStep);

interface Animatable {
  readonly target: number;
  readonly playing: boolean;
  stop(): void;
  to(value: number, timing?: Timing): Move;
  by(delta: number, timing?: Timing): Move;
}
interface Bounds {
  readonly min?: number;
  readonly max?: number;
  readonly step?: number | 'any';
}
interface StateOptions extends Bounds { history?: boolean }
export interface SliderOptions extends Bounds {
  value?: number;
  unit?: string;
  format?: (n: number) => string | number;
  dial?: boolean;
  stepper?: boolean;
}
export interface PlaybackOptions extends SliderOptions {
  duration?: number;
  loop?: boolean;
}
export interface Control<T, E extends HTMLElement = HTMLInputElement> extends Binding<T>, Styleable {
  readonly input: E;
  readonly element: HTMLElement;
}
export interface Slider extends Control<number>, Required<Bounds> {}
export interface Timeline extends Slider {
  readonly playing: boolean;
  stop(): void;
}
export interface SceneSlider extends Slider, Animatable {}
export interface Button extends HTMLButtonElement, Styleable {
  enabledWhen(condition: Binding<boolean> | (() => boolean)): this;
}
export interface BoardOptions {
  rows: number;
  columns: number;
  label?: string;
  cell(row: number, column: number): { text?: string | number; label?: string; active?: boolean };
  onSelect(row: number, column: number): void;
}
type Region = 'top' | 'bottom' | 'left' | 'right';
export interface LayoutOptions { controls?: Region; results?: Region; formula?: 'top' | 'bottom' }
type Section = HTMLDivElement & Styleable;
type View = MathMatrix | Element | { readonly element: HTMLElement | SVGSVGElement } | 'views' | 'controls' | 'results';
type Drawable = Styleable | MathObject;
export type OrderTarget = Drawable | View;
export type Layout<T extends readonly unknown[]> = Readonly<T> & Styleable & { readonly element: HTMLDivElement };
export interface Selection<T> extends Iterable<T> {
  readonly length: number;
  has(item: T): boolean;
  map<U>(fn: (item: T, index: number) => U): U[];
  clear(options?: { focus?: boolean }): void;
}

export interface History {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  undo(): void;
  redo(): void;
  reset(): void;
}
export interface Steps extends Styleable {
  readonly element: HTMLDivElement;
  readonly index: number;
  readonly length: number;
  layout(name: 'counter' | 'dots' | 'names'): this;
  goTo(index: number): Promise<boolean>;
  next(): Promise<boolean>;
  back(): boolean;
  reset(): boolean;
}

type Params = Record<string, unknown>;
export interface WidgetElement<P = Params, V = unknown> extends HTMLElement {
  params: P;
  readonly value: V;
}
export interface Widget<P = Params, V = unknown> {
  readonly host: WidgetElement<P, V>;
  readonly params: P;
  readonly views: Section;
  readonly controls: Section;
  readonly results: Section;
  theme(name?: string): string;
  layout(options?: LayoutOptions): void;
  state<T>(initial: T): Binding<T>;
  slider(label: string, options?: SliderOptions): Slider;
  play(label: string, options?: PlaybackOptions): Timeline;
  toggle(label: string, initial?: boolean): Control<boolean>;
  select<T extends string>(label: string, choices: readonly T[], initial?: NoInfer<T>): Control<T, HTMLSelectElement>;
  choice<T extends string>(label: string, choices: readonly T[], initial?: NoInfer<T>): Control<T, HTMLSelectElement>;
  button(label: string, action: () => void): Button;
  readout(label: string, value: Live<unknown>): HTMLOutputElement & Styleable;
  expose(value: Live<V>): void;
  /** Run now and on redraw. Returns an unsubscribe function. */
  watch(draw: () => void): () => void;
  /** Batch synchronous changes into a single host input event. */
  act<T>(action: () => T): T;
  /** Return a cleanup function to release external resources on disconnect. */
  onConnect(start: () => void | (() => void)): () => void;
  view<E extends Element>(element: E, update?: (element: E) => void): E & Styleable;
  grid(options: BoardOptions): Section;
}

type SceneOptions = { history?: boolean };
export type State<T> = Binding<T> & { readonly target: T } &
  ([T] extends [number] ? Animatable & Bounds : {});
export interface Scene<P = Params, V = unknown> extends Widget<P, V>, Drawings, Attachments {
  state<T>(initial: T, options?: [T] extends [number] ? StateOptions : SceneOptions): State<T>;
  slider(label: string, options?: SliderOptions & SceneOptions): SceneSlider;
  /** A labeled playback control has its own play button. */
  play(label: string, options?: PlaybackOptions & SceneOptions): SceneSlider;
  /** Simultaneous moves resolve true on completion and false on interruption. */
  play(...moves: Moves[] | [...Moves[], GroupTiming]): Promise<boolean>;
  sequence(...steps: SequenceStep[]): Promise<boolean>;
  wait(milliseconds: number): Wait;
  stop(): void;
  readonly playing: boolean;
  step(label: string, describe: () => Moves, timing?: GroupTiming): Steps;
  readonly steps: Steps;
  history(options?: { limit?: number; controls?: true }): History & Styleable & { readonly element: HTMLDivElement };
  history(options: { limit?: number; controls: boolean }): History;
  onRestore(fn: (action: 'undo' | 'redo' | 'reset') => void): () => void;
  /** Reorder existing drawings within one view. Batches keep their relative paint order. */
  bringToFront(...marks: OrderTarget[]): void;
  sendToBack(...marks: OrderTarget[]): void;
  moveForward(...marks: OrderTarget[]): void;
  moveBackward(...marks: OrderTarget[]): void;
  /** Place the first object immediately in front of or behind the reference. */
  placeAbove(mark: OrderTarget, reference: OrderTarget): void;
  placeBelow(mark: OrderTarget, reference: OrderTarget): void;
  hide(...marks: Drawable[]): void;
  show(...marks: Drawable[]): void;
  fadeIn(mark: Drawable, timing?: Timing): Move[];
  fadeOut(mark: Drawable, timing?: Timing): Move[];
  draw(mark: Drawable, timing?: Timing): Move;
  math(source: Live<string>, options?: { label?: string; color?: string; size?: number }): HTMLElement & Styleable;
  math(source: TemplateStringsArray, ...values: unknown[]): HTMLElement & Styleable;
  group(...points: MathFreePoint[]): PointGroup;
  group<T extends [View, ...View[]]>(...items: T): Layout<T>;
  row<T extends View>(count: number, make: (i: number) => T): Layout<T[]>;
  row<T extends [View, ...View[]]>(...items: T): Layout<T>;
  column<T extends View>(count: number, make: (i: number) => T): Layout<T[]>;
  column<T extends [View, ...View[]]>(...items: T): Layout<T>;
  grid(options: BoardOptions): Section;
  grid<T extends View>(rows: number, columns: number, make: (row: number, column: number) => T): Layout<T[]>;
  select<T extends string>(label: string, choices: readonly T[], initial?: NoInfer<T>): Control<T, HTMLSelectElement>;
  select<T extends View>(items: Iterable<T>, options?: { limit?: number }): Selection<T>;
}

/** Register a custom element once. Setup runs once for each instance. */
export function scene<P = Params, V = unknown>(tag: string, setup: (s: Scene<P, V>) => void): new () => WidgetElement<P, V>;
export function defineWidget<P = Params, V = unknown>(tag: string, setup: (w: Widget<P, V>) => void): new () => WidgetElement<P, V>;
export function inlineMath(source: string, doc?: Document): MathMLElement;
