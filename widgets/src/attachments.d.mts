import type { Live, Move, Styleable, Timing } from './index.mjs';
import type { Axes, CurveOptions, AngleOptions, ArrowOptions, VectorOptions, FieldOptions,
  MatrixRows, Plot, PlotPointOptions, PlotStroke, BarStyle, PointOptions, Position,
  SegmentOptions, Space, SpatialStroke, SpatialVectorOptions, Stroke } from './drawings.mjs';
import type { MathObject, MathPoint, MathCoordinate, MathFreePoint, MathMatrix, MathSegment, Model } from './models.mjs';

type PlanarStyle<T> =
  T extends MathPoint ? PointOptions :
  T extends Model<'graph' | 'parametric' | 'integral' | 'tangent'> ? CurveOptions :
  T extends Model<'segment'> ? SegmentOptions :
  T extends Model<'angle'> ? AngleOptions :
  T extends Model<'arrow'> ? ArrowOptions :
  T extends Model<'vector'> ? VectorOptions :
  T extends Model<'vectorField'> ? FieldOptions : Stroke;

type CompactStyle<T> =
  T extends MathPoint ? PlotPointOptions :
  T extends Model<'graph' | 'parametric' | 'tangent'> ? PlotStroke & { samples?: number } :
  T extends Model<'path' | 'polygon' | 'triangle'> ? PlotStroke & { closed?: boolean } : never;

export type AttachmentOptions<T extends MathObject> =
  T extends MathMatrix ? { label?: string } :
  T extends Model<'point3d'> ? { space?: Space; label?: string; color?: string; radius?: number } :
  T extends Model<'vector3d'> ? { space?: Space } & SpatialVectorOptions :
  T extends Model<'parametric3d'> ? { space?: Space; samples?: number } & SpatialStroke :
  T extends Model<'surface'> ? { space?: Space; color?: string; steps?: number } :
  T extends Model<'rectangles'> ? { plot?: Plot } & BarStyle :
  ({ axes?: Axes; plot?: never } & PlanarStyle<T>) | ({ plot: Plot; axes?: never } & CompactStyle<T>);

interface DrawingView<T> extends Styleable {
  readonly element: T extends MathMatrix ? HTMLElement : SVGElement;
  readonly elements: readonly Element[];
  color(color: string): this;
  dashed(pattern?: boolean | string): this;
  hide(): this;
  show(): this;
}
interface Drag {
  /** Requires a writable coordinate or parameter. */
  draggable(step?: number): this;
}
type About = Timing & { about?: Position };
export interface Transforms {
  moveTo(position: Position, timing?: Timing): Move;
  moveBy(offset: Position, timing?: Timing): Move;
  rotate(degrees: number, options?: About): Move;
  scale(factor: number, options?: About): Move;
  reflect(mirror: MathSegment, timing?: Timing): Move;
  transform(matrix: MathMatrix | Live<MatrixRows>, options?: About): Move;
}
type Interaction<T> =
  T extends MathFreePoint ? Drag & Transforms :
  T extends Model<'segmentPoint'> ? Drag & Pick<Transforms, 'moveTo'> :
  T extends Model<'circlePoint'> ? Drag & { rotate(degrees: number, timing?: Timing): Move } :
  T extends Model<'curvePoint'> ? Drag & { moveTo(t: Live<number> | Position, timing?: Timing): Move } :
  T extends MathCoordinate ? {} :
  T extends MathPoint ? Drag : {};

export type SceneView<T extends MathObject> = DrawingView<T> & Interaction<T>;
export interface Attachments {
  /** Draw only this object. A repeated attach without options returns the same view. */
  attach<T extends MathObject>(model: T, options: AttachmentOptions<NoInfer<T>> & { plot: Plot }): DrawingView<T>;
  attach<T extends MathObject>(model: T, options?: AttachmentOptions<NoInfer<T>>): SceneView<T>;
  attach<T extends [MathObject, MathObject, ...MathObject[]]>(...models: T): { [K in keyof T]: SceneView<T[K]> };
  /** Returns undefined until attached and after detach. */
  viewOf<T extends MathObject>(model: T): SceneView<T> | undefined;
  detach(...models: MathObject[]): void;
}
export {};
