/** Types for the plain-node frame build helpers, so `packages/ui/src/minionFrame/framesBuild.test.ts` typechecks. */
export interface RawImage { data: Buffer; w: number; h: number }
export interface Region { id: number; n: number; x0: number; y0: number; x1: number; y1: number; border: boolean }
export const SOLID: number;
export function fail(msg: string): never;
export function raw(file: string): Promise<RawImage>;
export function regions(img: RawImage, pred: (alpha: number) => boolean): { list: Region[]; lab: Int32Array };
export function cleanFrame(img: RawImage, what: string): {
  img: RawImage; body: Region; opening: Region; maxW: number;
  row(y: number): { o0: number; o1: number; i0: number; i1: number };
};
export function defringe(img: RawImage): number;
export function outlinePolygon(mask: Uint8Array, w: number, h: number, cx: number, cy: number, min?: number, max?: number): [number, number][];
export function tameHighlights(img: RawImage, curve: { knee: number; amount: number }): void;
