import { Scene, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { graphicsSection } from '../config/sections/graphics';
import { TuningStore } from '../config/TuningStore';
import { Renderer } from './Renderer';

vi.mock('three', async (importOriginal) => ({
  ...await importOriginal<typeof import('three')>(),
  WebGLRenderer: class {
    domElement = { width: 1280, height: 720 };
    shadowMap = {};
    autoClear = true;
    setDrawingBufferSize = vi.fn();
    setRenderTarget = vi.fn();
    render = vi.fn();
  },
}));

afterEach(() => vi.unstubAllGlobals());

it('warms the Tab render pass once before presenting the first gameplay frame', () => {
  vi.stubGlobal('window', { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {} });
  const renderer = new Renderer({} as HTMLCanvasElement, new TuningStore().register(graphicsSection));
  expect(renderer.webgl.setDrawingBufferSize).toHaveBeenCalledWith(1280, 720, 1);
  const scene = new Scene();
  scene.add(renderer.select.subject);
  const draw = vi.mocked(renderer.webgl.render);

  renderer.render(scene);
  expect(draw).toHaveBeenNthCalledWith(1, scene, renderer.camera);
  expect(draw).toHaveBeenCalledWith(renderer.select.subject, renderer.camera);
  expect(draw).toHaveBeenLastCalledWith(scene, renderer.camera);
  expect(renderer.select.subject.visible).toBe(true);
  expect(renderer.webgl.autoClear).toBe(true);
  expect(renderer.webgl.setRenderTarget).toHaveBeenLastCalledWith(null);

  draw.mockClear();
  renderer.render(scene);
  expect(draw).toHaveBeenCalledTimes(1);
  renderer.render(scene, new Vector3());
  expect(draw).toHaveBeenLastCalledWith(renderer.select.subject, renderer.camera);
});
