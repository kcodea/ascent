import { beforeAll, describe, expect, it, vi } from 'vitest';

// Warm the heavy imports here, on this hook's own timeout: an import inside a test body counts against that test's 5 s.
beforeAll(async () => {
  // One at a time: importing in parallel races a `vi.mock` factory, and the REAL module can slip through.
  await import('../shapeTextures');
  await import('../particleLayerPool');
  await import('./index');
  await import('./ribbon');
  await import('./shockwave');
}, 60_000);

// The load-time warm-up's COMPOSITION: the shape bake (Pixi's batch-shader link — the measured 0.6 s
// first-play freeze) must ride `prewarmFxMaterials` for the main canvas and `prewarmSlotRenderer` for the
// under / above canvases, each against the renderer it was handed. The custom-program warms are mocked out:
// they need a GL context, and their own contracts live with their modules.
vi.mock('../shapeTextures', () => ({ prewarmShapeTextures: vi.fn(), SHAPE_NAMES: ['circle'] }));
vi.mock('../particleLayerPool', () => ({ prewarmParticleLayers: vi.fn(), linkParticleMaterialOn: vi.fn(() => ({ id: 'particle' })), particleLayerPoolSize: () => 0, resetParticleLayerPool: vi.fn(), liveParticleCount: () => 0, liveLayerCount: () => 0 }));
vi.mock('./ribbon', () => ({ prewarmRibbonShaders: vi.fn(), linkRibbonShaderOn: vi.fn(() => ({ id: 'ribbon' })) }));
vi.mock('./lightning', () => ({ prewarmLightningShaders: vi.fn(), linkLightningShaderOn: vi.fn(() => ({ id: 'lightning' })) }));
vi.mock('./beam', () => ({ prewarmBeamShaders: vi.fn(), linkBeamShaderOn: vi.fn(() => ({ id: 'beam' })) }));
vi.mock('./shockwave', () => ({ prewarmShockwaveShaders: vi.fn(), linkShockwaveShaderOn: vi.fn(() => ({ id: 'shockwave' })) }));
vi.mock('./skewer', () => ({ prewarmSkewer: vi.fn(), resetSkewerPools: vi.fn() }));
vi.mock('./landHo', () => ({ prewarmLandHo: vi.fn(), resetLandHoPools: vi.fn() }));
vi.mock('./knock', () => ({}));
// The defs' filter programs (perf 2026-10-09): one step per filter kind, appended AFTER the primitive links.
const filterStep = vi.fn();
vi.mock('../filterPrewarm', () => ({ filterPrewarmSteps: vi.fn((r: unknown) => (r ? [filterStep] : [])) }));
// The defs' pictures (R-PERF-FX-IMAGE-HELD-01): one upload per picture, after every program link.
const imageStep = vi.fn(() => Promise.resolve());
vi.mock('../imagePrewarm', () => ({ imagePrewarmSteps: vi.fn((r: unknown) => (r ? [imageStep] : [])) }));
vi.mock('./wardGlass', () => ({ prewarmWardGlass: vi.fn(), resetWardGlassPools: vi.fn() }));
vi.mock('./wardSnap', () => ({ prewarmWardSnap: vi.fn(), resetWardSnapPools: vi.fn() }));
vi.mock('./burst', () => ({}));
vi.mock('./emitter', () => ({}));
vi.mock('./smoke', () => ({}));
vi.mock('./react', () => ({}));
vi.mock('./screen', () => ({}));
vi.mock('./lens', () => ({}));
vi.mock('./custom', () => ({}));

const prewarmRibbonShadersCalls = (m: typeof import('./ribbon')) => vi.mocked(m.prewarmRibbonShaders).mock.calls.length;

describe('FX pre-warm composition', () => {
  it('prewarmFxMaterials bakes the shapes (batch-shader link) on the main renderer, after the custom programs', async () => {
    const shapes = await import('../shapeTextures');
    const pool = await import('../particleLayerPool');
    const { prewarmFxMaterials } = await import('./index');
    const renderer = { id: 'main' } as unknown as import('pixi.js').Renderer;
    prewarmFxMaterials(renderer);
    expect(pool.prewarmParticleLayers).toHaveBeenCalledWith(renderer);
    expect(shapes.prewarmShapeTextures).toHaveBeenCalledTimes(1);
    expect(shapes.prewarmShapeTextures).toHaveBeenCalledWith(renderer);
  });

  it('a SLOT renderer gets a link-only set of every program — shapes first — and never the main-context pools', async () => {
    const shapes = await import('../shapeTextures');
    const pool = await import('../particleLayerPool');
    const ribbon = await import('./ribbon');
    const shock = await import('./shockwave');
    const { prewarmSlotRenderer, slotPrewarmSteps } = await import('./index');
    vi.mocked(shapes.prewarmShapeTextures).mockClear();
    vi.mocked(pool.prewarmParticleLayers).mockClear();
    vi.mocked(ribbon.prewarmRibbonShaders).mockClear();
    const under = { id: 'under' } as unknown as import('pixi.js').Renderer;
    const steps = slotPrewarmSteps(under);
    expect(steps.length).toBe(8);
    expect(steps[6], 'the filter links come after every primitive program').toBe(filterStep);
    expect(steps[7], 'the picture uploads come last').toBe(imageStep);
    steps[0]!();
    expect(shapes.prewarmShapeTextures).toHaveBeenCalledWith(under);
    expect(pool.linkParticleMaterialOn, 'the particle link is the SECOND step').not.toHaveBeenCalled();
    prewarmSlotRenderer(under);
    expect(pool.linkParticleMaterialOn).toHaveBeenCalledWith(under);
    expect(ribbon.linkRibbonShaderOn).toHaveBeenCalledWith(under);
    expect(shock.linkShockwaveShaderOn).toHaveBeenCalledWith(under);
    expect(pool.prewarmParticleLayers, 'the pools belong to the main context').not.toHaveBeenCalled();
    expect(prewarmRibbonShadersCalls(ribbon), 'no pooled ribbon warm on a slot').toBe(0);
  });

  it('fxPrewarmSteps links the batch shader (shape bake) FIRST, one program per step', async () => {
    const shapes = await import('../shapeTextures');
    const pool = await import('../particleLayerPool');
    const { fxPrewarmSteps } = await import('./index');
    vi.mocked(shapes.prewarmShapeTextures).mockClear();
    vi.mocked(pool.prewarmParticleLayers).mockClear();
    const renderer = { id: 'main' } as unknown as import('pixi.js').Renderer;
    const steps = fxPrewarmSteps(renderer);
    expect(steps.length).toBe(12);
    expect(steps[10], 'the filter links come after every primitive program').toBe(filterStep);
    expect(steps[11], 'the picture uploads come last').toBe(imageStep);
    expect(shapes.prewarmShapeTextures, 'building the steps must not run them').not.toHaveBeenCalled();
    steps[0]!();
    expect(shapes.prewarmShapeTextures).toHaveBeenCalledWith(renderer);
    expect(pool.prewarmParticleLayers, 'the particle link is a later step').not.toHaveBeenCalled();
    steps[1]!();
    expect(pool.prewarmParticleLayers).toHaveBeenCalledWith(renderer);
    expect(fxPrewarmSteps(null)).toEqual([]);
  });

  it('a null renderer warms nothing', async () => {
    const shapes = await import('../shapeTextures');
    const { prewarmFxMaterials } = await import('./index');
    vi.mocked(shapes.prewarmShapeTextures).mockClear();
    prewarmFxMaterials(null);
    expect(shapes.prewarmShapeTextures).not.toHaveBeenCalled();
  });
});
