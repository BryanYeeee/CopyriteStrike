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
    shadows: bool('Shadows', true),
    shadowMapSize: choice('Shadow map size', '2048', ['512', '1024', '2048', '4096'], {
      applies: 'rebuild',
    }),
    shadowExtent: num('Shadow extent', 70, 20, 150, 1, 'm'),
    exposure: num('Exposure', 1, 0.3, 2.5, 0.05),
    sunElevation: num('Sun elevation', 11, 2, 60, 0.5, 'deg'),
    sunAzimuth: num('Sun azimuth', 262, 0, 360, 1, 'deg'),
    sunIntensity: num('Sun intensity', 3, 0, 8, 0.1),
    skyLightIntensity: num('Sky light intensity', 0.9, 0, 3, 0.05),
    envIntensity: num('Environment intensity', 0.35, 0, 1.5, 0.05),
    fogDensity: num('Fog density', 0.0035, 0, 0.02, 0.0001, '1/m'),
    directionalFog: bool('Directional fog', true),
    adaptiveResolution: bool('Adaptive resolution', true),
  },
});

export type GraphicsTuning = SectionValues<typeof graphicsSection>;
