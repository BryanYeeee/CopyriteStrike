import { bool, choice, defineSection, num, type SectionValues } from '../params';

export const graphicsSection = defineSection({
  id: 'graphics',
  label: 'Graphics',
  scope: 'common',
  order: 30,
  collapsed: false,
  params: {
    quality: choice('Quality', 'auto', ['auto', 'low', 'medium', 'high']),
    maxPixelRatio: num('Max pixel ratio', 1.5, 0.5, 2, 0.05, '×'),
    antialias: bool('Antialias', true, { applies: 'reload' }),
    night: bool('Night mode (N)', false),
    exposure: num('Exposure', 1, 0.3, 2.5, 0.05),
    sunElevation: num('Sun elevation', 11, 2, 60, 0.5, 'deg'),
    sunAzimuth: num('Sun azimuth', 262, 0, 360, 1, 'deg'),
    sunIntensity: num('Sun intensity', 0.9, 0, 8, 0.1),
    ambientIntensity: num('Global ambient light', 2.2, 0, 4, 0.05),
    envIntensity: num('Environment intensity', 0.35, 0, 1.5, 0.05),
    fogDensity: num('Fog density', 0.0035, 0, 0.02, 0.0001, '1/m'),
    directionalFog: bool('Directional fog', true),
    adaptiveResolution: bool('Adaptive resolution', true),
  },
});

export type GraphicsTuning = SectionValues<typeof graphicsSection>;
