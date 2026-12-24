// Mathematical values can be created, queried and combined without a scene.
// The private brand represents registration in the internal identity map.
import type { Binding, Live } from './index.mjs';
import type { MatrixRows, Pair, Range } from './drawings.mjs';

declare const kind: unique symbol;
export interface Model<Kind extends string = string> { readonly [kind]: Kind }

declare const writable: unique symbol;
export interface MathState<T> extends Binding<T> { readonly [writable]: true }
export function state<T>(initial: T): MathState<T>;
/** Coalesce reactive updates from all synchronous writes in the callback. */
export function batch<T>(update: () => T): T;

type Scalar = Live<number>;
type Input = number | MathState<number>;
type XY = { readonly x: number; readonly y: number };
type LivePair = readonly [x: Scalar, y: Scalar];
type LiveCoordinates = { readonly value: readonly Scalar[] } | (() => readonly Scalar[]);
export type MathPosition = Live<LivePair | XY> | LiveCoordinates;
type PositionList = readonly (MathPosition | readonly number[])[];
type Source<Args extends number[], Value> =
  | ((...args: Args) => Value)
  | { evaluate(...args: Args): Value };

interface PointValue<Kind extends string> extends Model<Kind>, XY {
  distanceTo(other: MathPosition): number;
}
export interface MathFreePoint extends PointValue<'point'> {
  /** Both coordinates must be independently writable. */
  set(x: number, y: number): this;
}
export interface MathCoordinate extends PointValue<'point'> { (): [number, number] }
export interface MathSegmentPoint extends PointValue<'segmentPoint'> { readonly fraction: number }
export interface MathCirclePoint extends PointValue<'circlePoint'> { readonly degrees: number }
export interface MathCurvePoint extends PointValue<'curvePoint'> { readonly parameter: number }
export type MathPoint = PointValue<'point'> | MathSegmentPoint | MathCirclePoint | MathCurvePoint;

export function point(x: Input, y: Input): MathFreePoint;
export function point(pair: readonly [Input, Input]): MathFreePoint;
export function point(x: Scalar, y: Scalar): PointValue<'point'>;
export function point(source: MathPosition): PointValue<'point'>;
export function midpoint(a: MathPosition, b: MathPosition): MathCoordinate;
export function lerp(a: MathPosition, b: MathPosition, fraction: Scalar): MathCoordinate;
export function rotate(point: MathPosition, center: MathPosition, degrees: Scalar): MathCoordinate;
export function distance(a: MathPosition, b: MathPosition): number;
export function project(point: MathPosition, segment: MathSegment): MathCoordinate;
export function reflect(point: MathPosition, mirror: MathSegment): MathCoordinate;
export function intersection(first: MathSegment, second: MathSegment): MathCoordinate;

interface Edge {
  readonly start: MathPoint;
  readonly end: MathPoint;
  readonly length: number;
  midpoint(): MathCoordinate;
}
export interface MathArrow extends Model<'arrow'>, Edge {}
export interface MathSegment extends Model<'segment'>, Edge {
  point(fraction?: Scalar): MathSegmentPoint;
}
export interface MathAngle extends Model<'angle'> { readonly degrees: number }
export interface MathPath extends Model<'path'> { readonly points: readonly (Pair | null)[] }
interface PolygonValue {
  readonly points: readonly Pair[];
  readonly vertices: readonly MathPoint[];
  readonly sides: readonly MathSegment[];
  readonly area: number;
  readonly perimeter: number;
}
export interface MathPolygon extends Model<'polygon'>, PolygonValue {}
export interface MathTriangle extends Model<'triangle'>, PolygonValue {
  readonly vertices: readonly [MathPoint, MathPoint, MathPoint];
  /** Edges opposite vertices A, B and C, in that order. */
  readonly sides: readonly [MathSegment, MathSegment, MathSegment];
  centroid(): MathCoordinate;
}
interface CircleValue {
  readonly center: MathPoint;
  readonly radius: number;
  evaluate(degrees: number): Pair;
  point(degrees?: Scalar): MathCirclePoint;
}
export interface MathCircle extends Model<'circle'>, CircleValue {}
export interface MathSemicircle extends Model<'semicircle'>, CircleValue {
  readonly left: MathPoint;
  readonly right: MathPoint;
}
type PathPoints = readonly (MathPosition | readonly number[] | null)[];

export function segment(a: MathPosition, b: MathPosition): MathSegment;
export function arrow(a: MathPosition, b: MathPosition): MathArrow;
export function angle(a: MathPosition, vertex: MathPosition, b: MathPosition): MathAngle;
export function triangle(a: MathPosition, b: MathPosition, c: MathPosition): MathTriangle;
export function polygon(points: Live<PositionList | { readonly vertices: PositionList }>): MathPolygon;
export function path(points: Live<PathPoints | { readonly points: PathPoints }>): MathPath;
export function circle(center?: MathPosition, radius?: Scalar): MathCircle;
export function semicircle(left?: MathPosition, right?: MathPosition): MathSemicircle;

export interface MathVector extends Model<'vector'>, XY {
  readonly length: number;
  dot(other: MathPosition): number;
}
export interface MathVectorImage extends MathVector { (): [number, number] }
export interface MathVectorField extends Model<'vectorField'> {
  evaluate(x: number, y: number): Pair;
}
export interface MathMatrix extends Model<'matrix'> {
  readonly rows: readonly [Pair, Pair];
  readonly det: number;
  apply(vector: MathVector): MathVectorImage;
  apply(point: MathPosition): MathCoordinate;
}
export function vector(x: Scalar, y: Scalar): MathVector;
export function vector(source: MathPosition): MathVector;
export function matrix(rows: Live<MatrixRows> | { readonly rows: Live<MatrixRows> }): MathMatrix;
export function vectorField(fn: Source<[x: number, y: number], MathPosition>,
  options?: { angle?: Scalar }): MathVectorField;

type Parameter = Live<number | XY | LivePair | readonly number[]>;
interface Curve<T> {
  readonly range: Range;
  evaluate(t: number): T;
  point(parameter?: Parameter): MathCurvePoint;
  tangent(at: Parameter): MathTangent;
}
export interface MathTangent extends Model<'tangent'> {
  readonly slope: number;
  evaluate(x: number): number;
}
export interface MathIntegral extends Model<'integral'> { readonly value: number }
export interface MathGraph extends Model<'graph'>, Curve<number> {
  integral(from: Parameter, to: Parameter, options?: { samples?: number }): MathIntegral;
}
export interface MathParametric extends Model<'parametric'>, Curve<Pair> {}
export function graph(fn: Source<[x: number], number>, range?: Range): MathGraph;
export function parametric(fn: Source<[t: number], MathPosition | null>, range: Range): MathParametric;

type XYZ = XY & { readonly z: number };
type Triple<T> = readonly [x: T, y: T, z: T];
export type MathPosition3d = Live<Triple<Scalar> | XYZ> | LiveCoordinates;
export interface MathPoint3d extends Model<'point3d'>, XYZ {
  distanceTo(other: MathPosition3d): number;
}
export interface MathFreePoint3d extends MathPoint3d {
  set(x: number, y: number, z: number): this;
}
export interface MathVector3d extends Model<'vector3d'>, XYZ {
  readonly length: number;
  dot(other: MathPosition3d): number;
}
export interface MathParametric3d extends Model<'parametric3d'> {
  readonly range: Range;
  evaluate(t: number): [number, number, number];
}
export interface MathSurface extends Model<'surface'> {
  readonly uRange: Range;
  readonly vRange: Range;
  evaluate(u: number, v: number): [number, number, number];
}
export function point3d(x: Input, y: Input, z: Input): MathFreePoint3d;
export function point3d(source: Triple<Input>): MathFreePoint3d;
export function point3d(x: Scalar, y: Scalar, z: Scalar): MathPoint3d;
export function point3d(source: MathPosition3d): MathPoint3d;
export function vector3d(x: Scalar, y: Scalar, z: Scalar): MathVector3d;
export function vector3d(source: MathPosition3d): MathVector3d;
export function parametric3d(fn: Source<[t: number], MathPosition3d>, range: Range): MathParametric3d;
export function surface(fn: Source<[u: number, v: number], MathPosition3d>,
  uRange: Range, vRange: Range): MathSurface;
export const spatial: {
  readonly point: typeof point3d;
  readonly vector: typeof vector3d;
  readonly parametric: typeof parametric3d;
  readonly surface: typeof surface;
};

type Box<T> = readonly [x0: T, y0: T, x1: T, y1: T];
type Boxes = readonly Live<Box<Scalar>>[];
export interface MathRectangles extends Model<'rectangles'> {
  readonly boxes: readonly Box<number>[];
}
export function rectangles(boxes: Live<Boxes | { readonly boxes: Boxes }>): MathRectangles;

export type MathObject = MathPoint | MathSegment | MathArrow | MathAngle | MathPath |
  MathPolygon | MathTriangle | MathCircle | MathSemicircle | MathVector | MathVectorField |
  MathMatrix | MathGraph | MathParametric | MathTangent | MathIntegral | MathPoint3d |
  MathVector3d | MathParametric3d | MathSurface | MathRectangles;

export {};
