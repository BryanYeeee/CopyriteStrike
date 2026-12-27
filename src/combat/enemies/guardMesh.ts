import { Float32BufferAttribute, InstancedBufferGeometry } from 'three';
import { Armor } from './Armor';
import { TIP } from './staff';

const iron = 0x292a2b, black = 0x141619, silver = 0x969997, bone = 0xe7dfc8;
const rust = 0xa63620, red = 0xc64a2c, lamp = 0xffed79, brass = 0xe1b760;
const cloak = 0x785f44, scarf = 0xb6a48d, lining = 0x302921;
const emission = new Map([[lamp, 4]]);

/** Rigid joints use the same local +Z facing convention as the rest of the horde. */
export function guardMesh(lod: number, hood: boolean): InstancedBufferGeometry {
  const parts = new Map<number, Armor>();
  const part = (id: number) => {
    const armor = new Armor(emission);
    parts.set(id, armor);
    return armor;
  };
  const hi = lod === 0, mid = lod < 2, far = lod >= 3;
  const n = [9, 6, 4, 4, 3][lod], trim = hood ? rust : bone;
  const body = part(0);
  // Narrow mechanical waist, segmented breastplate and two shoulder shells.
  body.plate(iron, [[1.54,.15,.11],[.96,.104,.082]], n);
  body.plate(rust, [[1.57,.114,.09],[1.49,.22,.146],[1.32,.148,.113]], n);
  if (!far) {
    body.plate(black, [[1.38,.071,.046,.10],[1.08,.048,.04,.069]], n);
    body.plate(trim, [[1.54,.09,.046,.11],[1.30,.067,.05,.12]], n);
    body.plate(hood ? iron : rust, [[1.53,.036,.022,.153],[1.305,.031,.025,.16]], 5);
    body.lens(brass,1.30,.172,.044,0,n);
    body.lens(lamp,1.30,.183,.031,0,n);
    body.plate(iron, [[1.09,.132,.103],[.955,.099,.079]], n);
    body.plate(black, [[1.69,.064,.057],[1.545,.061,.054]], n);
    if (hi) for (let i = -2; i <= 2; i++)
      body.plate(silver, [[1.25,.004,.009,.152],[1.117,.004,.008,.109]], 4, i*.015);
  }
  // Slotted respirator, luminous eyes and either a striped skull or a cloth cowl.
  body.plate(hood ? lining : silver, [[1.86,.058,.074],[1.81,.093,.11],[far ? 1.56 : 1.68,.072,.086]], n);
  if (!far) {
    body.plate(black, [[1.797,.091,.053,.066],[1.727,.084,.049,.077]], n);
    body.plate(hood ? rust : bone, [[1.741,.081,.044,.075],[1.664,.055,.048,.057]], n);
    body.plate(iron, [[1.757,.027,.026,.122],[1.652,.022,.025,.109]], 6);
    if (hi) {
      body.plate(silver, [[1.747,.008,.009,.144],[1.66,.008,.01,.129]], 4);
      if (!hood) body.plate(rust, [[1.866,.025,.085],[1.813,.029,.121],[1.793,.025,.129]], 6);
      for (const side of [-1,1]) {
        body.lens(iron,1.76,.118,.03,.041*side,n);
        body.lens(brass,1.76,.129,.021,.041*side,n);
      }
    }
    for (const side of [-1,1]) body.lens(lamp,1.76,.138,.014,.041*side,n);
  }
  if (hood) {
    body.plate(cloak, [[1.916,.042,.092,.009],[1.86,.116,.136],[1.778,.15,.129,-.04],[1.563,.188,.126,-.081]], n);
    if (!far) {
      for (const s of [-1,1]) {
        body.plate(cloak, [[1.89,.038,.071,.037,.054*s],[1.822,.033,.109,.035,.104*s],
          [1.71,.034,.106,.009,.148*s],[1.56,.049,.13,-.012,.165*s]], n);
      }
      body.plate(scarf, [[1.643,.129,.135,0,0,.42],[1.565,.208,.166,0,0,.42],
        [1.519,.235,.162,0,0,.42]], n);
      // Layered cloth runs down the opposite shoulder to the belt.
      body.plate(scarf, [[1.561,.208,.172,0,0,-.53],[1.518,.237,.204,.007,0,-.53],
        [1.463,.246,.212,.009,0,-.53],[1.401,.228,.184,0,0,-.53]], n);
      if (mid) body.plate(0x86715c, [[1.464,.251,.218,.01,0,-.53],[1.441,.248,.215,.01,0,-.53]], n);
    }
    part(9).plate(cloak, [[1.562,.223,.073,-.087],[.46,.328,.057,-.279]], n);
  }

  for (const side of [-1,1]) {
    const thigh = part(side), shin = part(side*2), x = .129 * side;
    thigh.plate(trim, [[1.05,.048,.069],[.947,.083,.096],[far ? .55 : .605,.046,.052]], n,x);
    shin.plate(hood ? silver : bone, [[.563,.055,.062],[far ? .015 : .14,.031,.037]], n,x);
    if (!far) {
      thigh.plate(black, [[.656,.055,.058],[.51,.048,.055]], n,x);
      thigh.plate(trim, [[.868,.064,.064],[.642,.059,.066,.024]], n,x);
      shin.plate(iron, [[.181,.036,.042],[.069,.043,.049]], n,x);
      shin.plate(hood ? silver : bone, [[.121,.049,.077,.012],[.019,.061,.126,.044]], n,x);
      if (hi) {
        thigh.plate(iron, [[1.046,.054,.071],[.973,.056,.074]], n,x*.77);
        thigh.plate(trim, [[1.063,.027,.045],[.948,.05,.081]], n,x*1.28);
        thigh.plate(iron, [[.938,.044,.047],[.904,.04,.046]], n,x);
        shin.plate(silver, [[.517,.057,.081],[.453,.061,.082],[.264,.042,.041]], n,x);
      }
    }
    // Arm segments use a unit down axis, stretched between adjacent joint centres.
    const upper = part(side < 0 ? 5 : 3), lower = part(side < 0 ? 6 : 4);
    upper.plate(hood ? red : silver, [[.015,.055,.06],[-.31,.035,.044]], n);
    upper.plate(hood ? bone : rust, [[.097,.048,.064],[.062,.099,.093],[-.032,.137,.116]], n);
    lower.plate(hood ? rust : silver, [[.014,.046,.053],[-.34,.026,.036]], n);
    if (!far) {
      upper.plate(hood ? rust : bone, [[-.025,.116,.115],[-.063,.122,.119]], n);
      upper.plate(iron, [[-.251,.041,.045],[-.345,.042,.044]], n);
      lower.plate(hood ? red : bone, [[-.049,.058,.063],[-.196,.039,.041]], n);
      if (side > 0) lower.plate(iron, [[-.303,.036,.044],[-.424,.03,.037,.022]], n);
    }
  }
  const pole = part(8);
  pole.plate(iron, [[TIP,.021,.021],[-1.08,.021,.021]], mid ? 7 : 4);
  if (!far) {
    for (const y of mid ? [TIP, .18, -.13, -1.015] : [TIP]) {
      pole.plate(silver, [[y,.026,.026],[y-.057,.026,.026]], n);
      if (mid) pole.plate(brass, [[y-.02,.027,.027],[y-.035,.027,.027]], n);
    }
    pole.plate(black, [[.132,.031,.031],[-.13,.031,.031]], n);
    pole.plate(iron, [[.066,.059,.065],[-.058,.059,.065]], n);
    if (hi) for (let i = 0; i < 4; i++) {
      const h = .054-i*.029;
      pole.plate(silver, [[h,.038,.032,.04],[h-.02,.038,.031,.04]], 5);
    }
  }
  const geometry = new InstancedBufferGeometry();
  const pos: number[] = [], normals: number[] = [], colors: number[] = [], joints: number[] = [];
  const indices: number[] = [];
  for (const [joint, armor] of parts) {
    const g = armor.geometry(false);
    for (const index of g.index!.array) indices.push(index + joints.length);
    pos.push(...g.getAttribute('position').array);
    normals.push(...g.getAttribute('normal').array);
    colors.push(...g.getAttribute('color').array);
    for (let i = 0; i < g.getAttribute('position').count; i++) joints.push(joint);
    g.dispose();
  }
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('joint', new Float32BufferAttribute(joints, 1));
  geometry.setIndex(indices);
  return geometry;
}
