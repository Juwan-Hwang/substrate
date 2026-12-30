import { beforeEach, describe, expect, it, vi } from 'vitest';

const hf = vi.hoisted(() => ({
  env: { allowLocalModels: true, useBrowserCache: false } as Record<string, unknown>,
  pipeline: vi.fn(),
}));

vi.mock('@huggingface/transformers', () => hf);

import { createTransformers } from '../transformers';

beforeEach(() => {
  hf.pipeline.mockReset();
});

describe('createTransformers', () => {
  it('configures the HF env with defaults and is lazy', async () => {
    await createTransformers();
    expect(hf.env.allowLocalModels).toBe(false);
    expect(hf.env.useBrowserCache).toBe(true);
    expect(hf.pipeline).not.toHaveBeenCalled();

    await createTransformers({ allowLocalModels: true, useBrowserCache: false });
    expect(hf.env).toMatchObject({ allowLocalModels: true, useBrowserCache: false });
  });

  it('embeds with mean pooling and caches the extractor', async () => {
    const extractor = vi.fn(async (text: string) => ({
      data: new Float32Array([text.length, 0.5]),
    }));
    hf.pipeline.mockResolvedValue(extractor);
    const t = await createTransformers({ embedModel: 'my/embed' });
    expect(await t.embed('abc')).toEqual([3, 0.5]);
    expect(await t.embedBatch(['a', 'bb'])).toEqual([
      [1, 0.5],
      [2, 0.5],
    ]);
    expect(hf.pipeline).toHaveBeenCalledTimes(1);
    expect(hf.pipeline).toHaveBeenCalledWith('feature-extraction', 'my/embed');
    expect(extractor).toHaveBeenCalledWith('abc', { pooling: 'mean', normalize: true });
  });

  it('reranks each document against the query, defaulting missing scores to 0', async () => {
    const zs = vi.fn(async (doc: string) => ({ scores: doc === 'empty' ? [] : [doc.length / 10] }));
    hf.pipeline.mockResolvedValue(zs);
    const t = await createTransformers();
    expect(await t.rerank('q', ['abcd', 'empty', 'ab'])).toEqual([0.4, 0, 0.2]);
    expect(zs).toHaveBeenCalledWith('abcd', ['q']);
    expect(hf.pipeline).toHaveBeenCalledWith(
      'zero-shot-classification',
      'Xenova/distilbart-mnli-12-9',
    );
    await t.rerank('q', ['x']);
    expect(hf.pipeline).toHaveBeenCalledTimes(1);
  });

  it('classifies into label/score pairs using the classifier model', async () => {
    hf.pipeline.mockResolvedValue(async () => ({ labels: ['pos', 'neg'], scores: [0.9] }));
    const t = await createTransformers({ classifierModel: 'my/clf' });
    expect(await t.classify('great', ['pos', 'neg'])).toEqual([
      { label: 'pos', score: 0.9 },
      { label: 'neg', score: 0 },
    ]);
    await t.classify('x', ['a']);
    expect(hf.pipeline).toHaveBeenCalledTimes(1);
    expect(hf.pipeline).toHaveBeenCalledWith('zero-shot-classification', 'my/clf');
  });
});
