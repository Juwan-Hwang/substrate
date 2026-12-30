import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function load() {
  vi.resetModules();
  return import('../paint-worklets');
}

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:worklet');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('registerPaintWorklets', () => {
  it('is a no-op when CSS or the Paint API is unavailable', async () => {
    const { registerPaintWorklets } = await load();
    vi.stubGlobal('CSS', undefined);
    await expect(registerPaintWorklets()).resolves.toBeUndefined();
    vi.stubGlobal('CSS', {});
    await registerPaintWorklets();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('registers once via a blob URL and revokes it afterwards', async () => {
    const addModule = vi.fn(async () => {});
    vi.stubGlobal('CSS', { paintWorklet: { addModule } });
    const { registerPaintWorklets, paintWorkletSource } = await load();
    await Promise.all([registerPaintWorklets(), registerPaintWorklets()]);
    await registerPaintWorklets();
    expect(addModule).toHaveBeenCalledTimes(1);
    expect(addModule).toHaveBeenCalledWith('blob:worklet');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:worklet');
    const blob = vi.mocked(URL.createObjectURL).mock.calls[0]?.[0] as Blob;
    expect(blob.type).toBe('text/javascript');
    expect(await blob.text()).toBe(paintWorkletSource);
  });

  it('swallows addModule failures but still revokes the URL', async () => {
    const addModule = vi.fn(async () => {
      throw new Error('InvalidModificationError');
    });
    vi.stubGlobal('CSS', { paintWorklet: { addModule } });
    const { registerPaintWorklets } = await load();
    await expect(registerPaintWorklets()).resolves.toBeUndefined();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:worklet');
  });
});

describe('paintWorkletSource', () => {
  type PainterClass = { inputProperties: string[]; new (): { paint: (...a: unknown[]) => void } };

  function evaluate(source: string): Map<string, PainterClass> {
    const registry = new Map<string, PainterClass>();
    const registerPaint = (name: string, cls: PainterClass) => registry.set(name, cls);
    new Function('registerPaint', source)(registerPaint);
    return registry;
  }

  function fakeCtx() {
    const stops: [number, string][] = [];
    return {
      fills: 0,
      fillStyle: '' as unknown,
      stops,
      fillRect() {
        this.fills++;
      },
      createRadialGradient: () => ({
        addColorStop: (offset: number, color: string) => stops.push([offset, color]),
      }),
    };
  }

  it('registers the noise and mesh painters with their input properties', async () => {
    const { paintWorkletSource } = await load();
    const registry = evaluate(paintWorkletSource);
    expect([...registry.keys()]).toEqual(['substrate-noise', 'substrate-mesh']);
    expect(registry.get('substrate-noise')?.inputProperties).toEqual([
      '--noise-opacity',
      '--noise-scale',
    ]);
    expect(registry.get('substrate-mesh')?.inputProperties).toHaveLength(4);
  });

  it('noise paints a speckle count proportional to the area and scale', async () => {
    const { paintWorkletSource } = await load();
    const Noise = evaluate(paintWorkletSource).get('substrate-noise');
    if (!Noise) throw new Error('missing painter');
    const ctx = fakeCtx();
    const props = new Map([
      ['--noise-opacity', '0.5'],
      ['--noise-scale', '2'],
    ]);
    new Noise().paint(ctx, { width: 10, height: 10 }, props);
    expect(ctx.fills).toBe(12);
    expect(String(ctx.fillStyle)).toMatch(/, 0\.5\)$/);
  });

  it('mesh falls back to default colours and fills four gradients', async () => {
    const { paintWorkletSource } = await load();
    const Mesh = evaluate(paintWorkletSource).get('substrate-mesh');
    if (!Mesh) throw new Error('missing painter');
    const ctx = fakeCtx();
    const props = new Map([['--mesh-color-1', ' red ']]);
    new Mesh().paint(ctx, { width: 100, height: 50 }, props);
    expect(ctx.fills).toBe(4);
    expect(ctx.stops[0]).toEqual([0, 'red']);
    expect(ctx.stops[2]).toEqual([0, 'rgba(88, 86, 214, 0.10)']);
    expect(ctx.stops.filter(([o]) => o === 1).every(([, c]) => c === 'transparent')).toBe(true);
  });
});
