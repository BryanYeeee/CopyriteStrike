import { Armor, armorMesh } from './Armor';
import { LEGION_HEIGHT, type Legion } from './legion';

const iron = 0x30303c, black = 0x14141e, bronze = 0xa16a3e, gold = 0xefbc74;
const steel = 0x95939c, ivory = 0xe3c69a, cloth = 0x8b1e29, crimson = 0xc42934;
const ember = 0xff1206, fire = 0xff8112, cyan = 0x11a6ff;
const emission = new Map([[ember, 2], [fire, 3], [cyan, 3]]);

function skull(a: Armor, x: number, y: number, z: number) {
  a.block(ivory,x,y,z,.115,.087,.052);
  a.block(ivory,x,y-.052,z,.063,.045,.048);
  for (const s of [-1,1]) a.block(black,x+s*.03,y-.006,z+.027,.028,.025,.01,s*.18);
}

function greatsword(a: Armor, detailed: boolean) {
  a.block(black,0,.04,0,.058,.37,.055);
  a.block(gold,0,-.119,0,.378,.057,.094);
  a.block(steel,0,-.396,0,.162,.516,.048);
  a.block(steel,0,-.644,0,.114,.114,.048,Math.PI/4);
  a.block(iron,0,-.388,0,.114,.501,.059);
  a.block(ember,0,-.4,.031,.019,.51,.01);
  if (!detailed) return;
  for (const s of [-1,1]) {
    a.block(bronze,.16*s,-.117,0,.059,.114,.084,-.37*s);
    for (const y of [-.29,-.48]) a.block(ember,.023*s,y,.033,.014,.061,.01,-s*.83);
  }
  a.block(gold,0,.187,0,.092,.074,.083);
  a.block(bronze,0,-.12,0,.102,.102,.108,Math.PI/4);
  a.block(ember,0,-.12,.059,.053,.053,.02,Math.PI/4);
}

function greataxe(a: Armor, detailed: boolean) {
  a.block(black,0,.135,0,.061,1.175,.061);
  a.block(bronze,0,.59,0,.119,.452,.11);
  for (const s of [-1,1]) {
    const w = s < 0 ? .248 : .164;
    a.block(iron,s*w*.5,.593,0,w,.267,.088);
    a.block(steel,s*w,.593,0,.066,.358,.067);
    if (detailed) {
      for (const end of [-1,1]) {
        a.block(steel,s*(w-.02),.593+end*.195,0,.068,.111,.067,end*s*.48);
      }
      a.block(ember,s*(w-.053),.593,.046,.021,.25,.014);
    }
  }
  a.block(gold,0,-.418,0,.105,.087,.102);
  if (detailed) skull(a,0,.596,.067);
}

/** +Z faces the player. Signed joints pair the thigh, shin, upper arm and gauntlet. */
export function legionMesh(lod: number, kind: Legion) {
  const parts = new Map<number, Armor>();
  function part(joint: number) {
    const a = new Armor(emission, lod >= 2);
    parts.set(joint,a);
    return a;
  }
  const near = lod === 0, detailed = lod < 2, far = lod === 3;
  const axe = kind === 'Flame Warden', claws = kind === 'Azure Reaver';
  const metal = claws ? 0x194d81 : axe ? 0x423438 : iron;
  const glow = claws ? cyan : ember;
  const body = part(0);
  body.block(black,0,.986,0,.484,.574,.299);
  body.block(metal,0,1.171,0,.62,.294,.376);
  body.block(bronze,0,.838,0,.52,.082,.349);
  body.block(metal,0,LEGION_HEIGHT-.146,.016,.304,.292,.285);
  body.block(black,0,1.477,.162,.309,.077,.026);
  body.block(cloth,0,.603,.18,.176,.419,.042);
  if (detailed) {
    body.block(bronze,0,1.324,0,.385,.045,.356);
    body.block(gold,0,1.478,.179,.024,.25,.026);
    body.block(metal,0,.95,0,.507,.116,.333);
    body.block(gold,0,1.142,.194,.129,.129,.034,Math.PI/4);
    body.block(black,0,1.142,.216,.079,.079,.019,Math.PI/4);
    body.block(glow,0,1.142,.23,.045,.045,.016,Math.PI/4);
    body.block(bronze,0,1.047,.191,.524,.024,.02);
  }
  if (near) {
    skull(body,0,.845,.207);
    body.block(glow,0,1.419,.196,.01,.098,.011);
    body.block(gold,0,.555,.206,.058,.058,.01,Math.PI/4);
    body.block(gold,0,.555,.21,.015,.2,.01);
    body.block(black,0,.95,.172,.496,.014,.01);
  }
  if (axe) {
    body.block(crimson,0,1.689,-.073,.103,.175,.32);
    body.block(crimson,0,1.584,-.236,.111,.235,.113);
    body.block(bronze,0,1.611,0,.138,.061,.24);
  }
  if (!claws) {
    const cape = part(6);
    cape.block(cloth,0,.871,-.212,.964,.872,.055);
    if (near) {
      for (let i=-3; i<=3; i++) {
        const h = 1.052-.043*Math.abs(i);
        cape.block(i%2 ? cloth : 0x6e1421,i*.138,1.305-h/2,-.248,.139,h,.041);
      }
      for (let i=0; i<4; i++) cape.block(gold,0,.871,-.274,.028,i%2 ? .388 : .552,.016,i*Math.PI/4);
      cape.block(bronze,0,.871,-.292,.142,.142,.029,Math.PI/4);
      cape.block(cloth,0,.871,-.309,.094,.094,.018,Math.PI/4);
    }
  }
  for (const s of [-1,1]) {
    body.block(glow,.077*s,1.479,.181,.105,.027,.024,.226*s);
    if (!axe) {
      body.block(bronze,.186*s,1.54,0,.131,.078,.096,s*.27);
      body.plate(gold, [[1.774,.008,.008,.02,-.056*s],[1.65,.049,.047],[1.55,.061,.063]],4,.238*s);
    }
    if (claws) {
      body.block(metal,.331*s,1.369,-.204,.182,.572,.193);
      body.block(gold,.331*s,1.643,-.204,.201,.054,.224);
      body.block(cyan,.331*s,1.583,-.204,.19,.025,.203);
    }
    if (near) {
      body.block(gold,.171*s,1.177,.196,.231,.025,.021,s*.382);
      body.block(bronze,.242*s,.77,.132,.109,.219,.099,s*.275);
      body.block(metal,.243*s,.788,.148,.114,.206,.105,s*.275);
      body.block(bronze,.121*s,1.411,.16,.023,.105,.03,-.2*s);
    }

    const leg = part(s), boot = part(2*s), x = .159*s;
    leg.block(metal,x,.597,0,.244,.388,.253);
    boot.block(metal,x,.218,0,.235,.41,.246);
    if (!far) boot.block(black,x,.07,.056,.277,.14,.382);
    if (detailed) {
      boot.block(metal,x,.11,.058,.28,.095,.384);
      boot.block(bronze,x,.404,.1,.264,.148,.147);
      boot.block(iron,x,.409,.13,.224,.124,.119);
      boot.block(gold,x,.175,0,.252,.036,.271);
    }
    if (near) {
      leg.block(black,x,.506,0,.251,.083,.26);
      boot.block(bronze,x,.272,.126,.024,.144,.018);
      boot.block(gold,x,.416,.195,.049,.049,.013,Math.PI/4);
      boot.block(bronze,x,.067,.059,.286,.023,.391);
    }

    const upper = part(3*s), lower = part(4*s), arm = .443*s;
    upper.block(black,arm,1.063,0,.195,.331,.204);
    lower.block(metal,arm,.79,0,.214,.398,.235);
    body.block(metal,arm,1.249,0,.337,.257,.407);
    body.block(bronze,arm,1.138,0,.355,.059,.423);
    if (!far) body.plate(bronze, [[1.583,.005,.005,0,.089*s],[1.354,.08,.089]],4,arm);
    if (detailed) {
      body.block(bronze,arm,1.37,0,.307,.034,.377);
      body.plate(gold, [[1.459,.003,.004,0,.256*s],[1.287,.062,.069,0,.128*s]],4,arm);
      lower.block(bronze,arm,.933,0,.238,.066,.264);
      lower.block(gold,arm,.731,0,.227,.037,.253);
      lower.block(black,arm,.643,0,.195,.173,.209);
    }
    if (detailed) {
      upper.block(metal,arm,1.047,0,.207,.072,.217);
      lower.block(bronze,arm+.119*s,.836,0,.048,.182,.142,s*.16);
      if (axe || claws) skull(body,arm,1.263,.216);
      else body.block(bronze,arm,1.253,.213,.092,.092,.02,Math.PI/4);
      if (near) {
        for (let i=-1; i<=1; i++) {
          body.block(gold,arm+i*.109,1.14,.214,.021,.021,.018);
          lower.block(steel,arm+i*.059,.638,.115,.047,.086,.042);
        }
      }
    }
    if (claws) {
      for (const i of far ? [0] : [-1,0,1]) {
        lower.block(gold,arm+i*.074,.544,.146,.043,.241,.054,-i*.067);
        if (!far) lower.block(steel,arm+i*.081,.418,.113,.04,.063,.112);
      }
      if (!far) lower.block(cyan,arm,.834,.123,.067,.067,.015,Math.PI/4);
    } else if (axe && s > 0) {
      const flame = part(7);
      flame.block(ember,0,.206,0,.139,.139,.142,Math.PI/4);
      flame.block(fire,0,.201,.073,.089,.089,.018,Math.PI/4);
      if (!far) {
        flame.block(ember,.037,.306,0,.071,.135,.074,-.27);
        flame.block(fire,-.063,.265,0,.058,.115,.082,.34);
      }
    }
  }
  if (axe) greataxe(part(5),near);
  else if (!claws) greatsword(part(5),near);
  return armorMesh(parts);
}
