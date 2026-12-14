import { bool, defineSection, num, type SectionValues } from '../params';

export const inputSection = defineSection({
  id: 'input',
  label: 'Input',
  scope: 'common',
  order: 20,
  collapsed: false,
  params: {
    tapThreshold: num('Tap threshold', 0.18, 0.08, 0.4, 0.01, 's', {
      hint: 'Shift: shorter is a roll, longer is a sprint',
    }),
    actionBufferTime: num('Action buffer', 0.15, 0, 0.4, 0.01, 's', { hint: 'Slide / dodge buffer' }),
    confirmLeave: bool('Confirm before leaving', true, { hint: 'Guards against Ctrl+W' }),
    rawMouse: bool('Raw mouse input', true, {
      applies: 'next-action',
      hint: 'Takes effect on the next pointer lock',
    }),
  },
});

export type InputTuning = SectionValues<typeof inputSection>;
