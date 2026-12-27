import { Armor } from './Armor';

const steel = 0x486b91, edge = 0x87a1b8, blue = 0x254064, red = 0xa4313a, wine = 0x501f2c;
const black = 0x141922, gun = 0x373e4a, gold = 0xe8b86b;
const core = 0xff9a28, hot = 0xffed98, eye = 0xff0201;
const emission = new Map([[core, 5], [hot, 5], [eye, 1.6]]);

export function giantArmor() {
  const head = new Armor(emission), chest = new Armor(emission), pelvis = new Armor(emission);
  const thigh = new Armor(emission), shin = new Armor(emission), foot = new Armor(emission);
  const upper = new Armor(emission), forearm = new Armor(emission);

  head.plate(gun, [[0.055,.074,.072],[-.078,.068,.066]]);
  head.plate(wine, [[.221,.063,.077],[.178,.101,.108],[.054,.091,.088],[.006,.064,.079,.01]]);
  head.plate(red, [[.252,.042,.06],[.234,.078,.095],[.19,.104,.111],[.148,.11,.124]]);
  head.plate(black, [[.152,.104,.119],[.101,.098,.119]]);
  head.plate(gold, [[.119,.095,.047,.08],[.088,.086,.049,.081],[.048,.054,.04,.087]], 6);
  head.plate(gold, [[.153,.018,.021,.11],[.091,.023,.027,.118]], 4);
  head.plate(red, [[.043,.047,.021,.103],[.011,.036,.021,.092]], 6);
  for (const s of [-1, 1]) {
    head.lens(black,.132,.112,.024,.044*s, 8);
    head.lens(eye,.132,.12,.014,.044*s, 8);
    head.plate(red, [[.196,.02,.025,.098],[.149,.023,.027,.104]], 6, s*.063);
    head.plate(edge, [[.183,.013,.037],[.079,.013,.034]], 6, s*.102);
  }

  chest.plate(black, [[.67,.08,.08],[.57,.146,.13],[.25,.181,.116],[.01,.14,.102]]);
  for (let i = 0; i < 4; i++) {
    const h = .11 + i*.075;
    chest.plate(i % 2 ? steel : blue, [[h,.155,.128],[h-.052,.145,.127],[h-.068,.126,.11]]);
  }
  for (const s of [-1, 1]) {
    chest.plate(wine, [[.31,.042,.068],[.03,.025,.048]], 6, s*.157);
    chest.plate(gun, [[.29,.018,.022,.076],[.023,.017,.022,.063]], 6, s*.134);
  }
  chest.plate(blue, [[.51,.247,.157],[.318,.222,.16],[.25,.178,.124]], 10);
  chest.plate(steel, [[.619,.134,.125],[.564,.252,.157],[.416,.267,.201],[.332,.244,.172],[.305,.184,.158]], 10);
  chest.plate(edge, [[.623,.131,.123],[.603,.165,.139]]);
  chest.lens(black,.453,.188,.088);
  chest.lens(wine,.453,.204,.074);
  chest.lens(gold,.453,.219,.057);
  chest.lens(core,.453,.232,.045);
  chest.lens(hot,.453,.244,.032);
  pelvis.plate(black, [[.07,.183,.117],[-.107,.125,.096]]);
  pelvis.plate(blue, [[.079,.211,.144],[.016,.197,.143],[-.09,.087,.108]]);
  pelvis.plate(steel, [[.069,.105,.04,.12],[.007,.084,.043,.123],[-.082,.05,.029,.101]],6);

  upper.plate(black, [[.051,.091,.097],[-.345,.058,.061]]);
  upper.plate(red, [[-.04,.086,.087],[-.138,.105,.106],[-.25,.071,.078],[-.28,.059,.063]]);
  upper.plate(blue, [[.082,.082,.082],[-.084,.13,.141],[-.112,.119,.124]]);
  upper.plate(steel, [[.123,.054,.07],[.087,.112,.108],[-.047,.138,.145],[-.079,.132,.143]]);
  upper.lens(gun,-.02,.133,.026,0,6);
  forearm.plate(gun, [[.044,.06,.062],[-.345,.052,.056]]);
  forearm.plate(blue, [[-.015,.098,.106],[-.21,.079,.082],[-.299,.055,.054]]);
  forearm.plate(steel, [[-.032,.103,.108],[-.103,.105,.098],[-.234,.068,.073]]);
  forearm.plate(edge, [[-.238,.071,.074],[-.253,.069,.069]]);
  forearm.plate(black, [[-.302,.059,.055],[-.412,.071,.05]]);
  forearm.plate(steel, [[-.329,.066,.063],[-.399,.072,.056]]);
  forearm.lens(gold,-.365,.056,.039);
  forearm.lens(core,-.365,.065,.03);
  for (let i = -1.5; i <= 1.5; i++) {
    forearm.plate(gun, [[-.397,.017,.027],[-.438,.016,.025,.006],[-.467,.014,.02,.022]], 5, i*.031);
  }
  thigh.plate(black, [[.012,.104,.112],[-.46,.067,.068]]);
  thigh.plate(wine, [[-.012,.087,.101],[-.102,.122,.138],[-.36,.081,.092]]);
  thigh.plate(red, [[-.065,.106,.126],[-.168,.126,.145],[-.295,.103,.115],[-.372,.067,.094]]);
  shin.plate(black, [[.074,.067,.08],[-.419,.065,.06]]);
  shin.plate(red, [[.073,.071,.06,.054],[.014,.086,.066,.058],[-.096,.061,.05,.052]]);
  shin.plate(blue, [[-.043,.093,.11],[-.149,.106,.12],[-.39,.073,.078]]);
  shin.plate(steel, [[-.074,.095,.123],[-.164,.106,.13],[-.32,.075,.086],[-.354,.077,.09]]);
  foot.plate(blue, [[.072,.078,.092],[-.037,.092,.145,.053],[-.111,.1,.184,.078]]);
  foot.plate(steel, [[-.024,.081,.096,.12],[-.081,.102,.135,.13],[-.106,.102,.132,.13]]);
  foot.plate(black, [[-.102,.106,.195,.078],[-.13,.107,.195,.078]]);

  return { head: head.geometry(), chest: chest.geometry(), pelvis: pelvis.geometry(),
    upper: upper.geometry(), forearm: forearm.geometry(), thigh: thigh.geometry(),
    shin: shin.geometry(), foot: foot.geometry() };
}
