import type { Live, Move, Slider, Styleable, Timing } from './index.mjs';
import type { MathFreePoint, MathPosition, MathPosition3d } from './models.mjs';
import type { Transforms } from './attachments.mjs';

export type Range = readonly [min: number, max: number];
export type Pair = readonly [x: number, y: number];
type LivePair = readonly [x: Live<number>, y: Live<number>];
export type MatrixRows = readonly [LivePair, LivePair];
export type Position = MathPosition;
type Format = (value: number) => string | number;

export interface Stroke {
  color?: string;
  width?: number | string;
  dash?: boolean | string;
  opacity?: number | string;
  fill?: string;
}
export interface ArrowOptions extends Stroke { head?: number }
export interface VectorOptions extends ArrowOptions { from?: Position }
export interface FieldOptions extends ArrowOptions { x?: Range; y?: Range; step?: number }
export interface LabelOptions {
  color?: string;
  dx?: Live<number>;
  dy?: Live<number>;
  size?: number | string;
  anchor?: 'start' | 'middle' | 'end';
}
export interface PointOptions extends LabelOptions {
  label?: string;
  radius?: number;
  coordinates?: boolean;
  step?: number;
}
export interface SegmentOptions extends Stroke {
  length?: Live<boolean | 'beside' | 'inline' | 'dimension'>;
  mark?: Live<false | 'equal' | 'parallel'>;
  format?: Format;
  size?: number | string;
}
export interface AngleOptions extends Stroke {
  radius?: number;
  size?: number | string;
  label?: false | string | Format;
}
export interface PointGroup extends ReadonlyArray<MathFreePoint>, Styleable, Transforms {}
interface ViewOptions { label?: string; maxHeight?: number }
type LegendOptions = { grid?: boolean } & (
  | { legend: 'live'; at: Live<number> }
  | { legend?: boolean | 'top' | 'direct'; at?: Live<number> }
);
export interface AxisOptions {
  label?: string;
  ticks?: boolean | readonly number[];
  format?: Format;
}
export type AxesOptions = ViewOptions & LegendOptions & { x?: AxisOptions; y?: AxisOptions };
export interface CurveOptions extends Stroke { label?: string; samples?: number }

type PlotAxis = Range | (AxisOptions & { range?: Range });
export type PlotOptions = LegendOptions & { label?: string; x?: PlotAxis; y?: PlotAxis };
export interface PlotPointOptions {
  label?: string;
  color?: string;
  radius?: number;
  coordinates?: boolean;
  drag?: Slider | ((x: number, y: number) => void);
  step?: number;
}
export type PlotStroke = Pick<CurveOptions, 'label' | 'color' | 'width' | 'dash' | 'fill'>;
export type BarStyle = Pick<CurveOptions, 'label' | 'color' | 'width' | 'opacity'>;

export interface SpaceOptions extends ViewOptions {
  radius?: number;
  azimuth?: number;
  elevation?: number;
  axes?: boolean;
  axisLabels?: boolean;
}
export interface SpatialStroke { color?: string; width?: number }
export interface SpatialVectorOptions extends SpatialStroke { from?: MathPosition3d }

declare const target: unique symbol;
interface DrawingTarget<Kind> extends Styleable {
  readonly [target]: Kind;
  readonly element: SVGSVGElement;
}
export interface Axes extends SVGGElement, DrawingTarget<'axes'> {}
export interface Plot extends DrawingTarget<'plot'> {}
export interface Space extends DrawingTarget<'space'> {
  readonly azimuth: number;
  readonly elevation: number;
  orbit(azimuth: number, elevation: number, timing?: Timing): Move;
  reset(): void;
}

/** These set up a coordinate system or an annotation. Use attach() to draw a model. */
export interface Drawings {
  bounds(xMin: number, xMax: number, yMin: number, yMax: number, options?: string | ViewOptions): void;
  axes(xRange: Range, yRange: Range, options?: AxesOptions): Axes;
  plot(options?: PlotOptions): Plot;
  space(options?: SpaceOptions): Space;
  label(text: Live<string | number>, at: Position, options?: LabelOptions): SVGTextElement & Styleable;
}
