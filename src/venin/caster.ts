import * as T from 'three';

import { Armature, Shell, type Point3, type Ring, type Weight } from '../drake/loft';
import { V } from '../scene/kit';
import { ease, TAU } from '../sim/course';

const black=0x180f13,coal=0x2b1920,hide=0x513126,cloak=0x87341e,copper=0xbc6336,rust=0x532020,trim=0xe39e62;
const ash=0xa77b6b,sallow=0x7d5549,shadow=0x412622;
const ember=new T.Color(1.84,.021,.007),blaze=new T.Color(4.81,.067,.027);
const sides=[-1,1];
const axis=V(0,0,1);

function sculpt() {
  const art=new Armature(),shell=new Shell();
  const root=art.add([0,0,0],-1,'Boots');
  const spine=art.add([0,1.031,.008],root,'Spine');
  const hood=art.add([0,1.642,.061],spine,'Hood');
  const mantle=art.add([0,1.467,-.14],spine,'Mantle');
  const hem=art.add([0,.879,-.469],mantle,'Hem');
  const arms=sides.map(s=>{
    const shoulder=art.add([.232*s,1.501,.02],spine,'Shoulder');
    const elbow=art.add([.519*s,1.321,.179],shoulder,'Elbow');
    const palm=art.add([.749*s,1.541,.351],elbow,'Palm');
    return {s,shoulder,elbow,palm};
  });
  const rings=(rows:Ring[],bone:Weight,colour:number,detail=10)=>shell.sweep(rows,detail,colour,bone,{axis,shape:.87});
  rings([[0,.639,.04,.247,.195],[0,.838,.009,.229,.182],[0,1.054,0,.185,.134]],root,coal);
  rings([[0,1.017,.002,.174,.14],[0,1.179,.021,.196,.127],[0,1.378,.024,.232,.153],
    [0,1.511,.015,.268,.134],[0,1.611,.016,.117,.093]],spine,coal);
  rings([[0,1.019,.011,.201,.151],[0,1.126,.015,.21,.151]],spine,hide);
  rings([[0,1.087,.014,.21,.161],[0,1.113,.014,.214,.161]],spine,copper);
  shell.ellipsoid([0,1.074,.166],[.072,.051,.019],spine,copper,8,[0,0,0],.51);
  shell.ellipsoid([0,1.074,.181],[.042,.027,.013],spine,coal,7,[0,0,0],.64);
  // Heavy split coat. The leading boot is outside the slit in the skirt.
  for(const {s,shoulder,elbow,palm} of arms) {
    const pt=(x:number,y:number,z:number):Point3=>[s*x,y,z];
    const row=(x:number,y:number,z:number,r:number,d=r):Ring=>[...pt(x,y,z),r,d];
    const f=s*.153;
    rings([row(.138,.832,f*.53,.121),row(.196,.598,f,.104),row(.216,.433,f,.079)],root,coal,8);
    rings([row(.212,.469,f,.093),row(.218,.329,f,.084),row(.242,.101,f,.069)],root,hide,8);
    rings([row(.221,.414,f,.094),row(.223,.395,f,.092)],root,copper,7);
    shell.ellipsoid(pt(.249,.073,f+.046),[.087,.073,.16],root,black,8,[.09,s*.179,0],.69);
    for(let i=0;i<=8;i++){
      const v=i/8;
      for(let j=0;j<=12;j++) {
        const u=j/12,phi=.056+u*3.095+v*.354*(1-u);
        const fold=Math.cos(u*26+v*1.7)*(.012+.046*v);
        const w=.184+.224*v+fold;
        const p=V(s*w*Math.sin(phi),1.083-v*(.869-.155*Math.cos(phi)+fold),
          .013+Math.cos(phi)*(.149+.17*v+fold)-v*v*.117);
        const c=j===0||i===8?copper:j<4?rust:coal;
        const ix=shell.add(p,c,[spine,root,ease(v*5.7)],u,v);
        if(i&&j)shell.quad(ix-14,ix-1,ix,ix-13);
      }
    }
    for(let i=0;i<=10;i++) {
      const v=i/10;
      for(let j=0;j<=5;j++) {
        const f=j/5;
        const ripple=Math.sin(f*9.234-v*5.219)*(.017+.044*v);
        const p=V(s*(.087+.157*f+.523*v*v)+.193*v*v,1.562-.052*f-v*(1.437-.194*f+.067*s),
          .197-.166*f-.992*v*v+ripple);
        const c=j===0||i===9?copper:j===1?rust:cloak;
        const ix=shell.add(p,c,[spine,mantle,ease(v*1.653)],f,v);
        if(i&&j)shell.quad(ix-7,ix-1,ix,ix-6);
      }
    }
    rings([row(.047,1.122,.154,.017),row(.141,1.32,.163,.032),row(.208,1.527,.101,.048),
      row(.218,1.561,-.051,.026)],spine,cloak,6);
    shell.sweep([row(.032,1.124,.167,.006),row(.137,1.346,.19,.011),row(.192,1.522,.136,.014)],5,trim,spine);
    shell.ellipsoid(pt(.257,1.482,.044),[.146,.135,.167],shoulder,rust,9,[.29,0,-s*.435]);
    shell.sweep([row(.21,1.503,.017,.123),row(.316,1.439,.073,.137),
      row(.43,1.382,.122,.106),row(.535,1.316,.178,.086)],9,coal,shoulder);
    for(let i=0;i<3;i++){
      const d=i*.057;
      shell.sweep([row(.183+d,1.58-d*.323,.084,.072,.023),row(.276+d,1.586-d*.591,.05,.162,.054),
        row(.347+d,1.633-d*.789,-.035,.081,.029),row(.413+d,1.693-d*.997,-.106,.005)],
        7,(t,a)=>t>.62?copper:Math.cos(a)>.256?cloak:rust,shoulder,{shape:.69});
    }
    shell.ellipsoid(pt(.517,1.323,.178),[.099,.098,.095],elbow,coal,8);
    shell.sweep([row(.51,1.319,.171,.109),row(.568,1.355,.234,.116),
      row(.636,1.421,.289,.079),row(.728,1.522,.352,.049)],9,(t,a)=>t<.4?rust:hide,elbow);
    for(let i=0;i<3;i++){
      const d=.039*i,r=.108-.013*i;
      shell.sweep([row(.621+d,1.407+d,.271+d*.692,r),row(.631+d,1.418+d,.282+d*.692,r)],7,
        i===1?cloak:trim,elbow);
    }
    shell.ellipsoid(pt(.754,1.553,.352),[.067,.073,.046],palm,sallow,8,[-.248,0,-s*.24]);
    shell.ellipsoid(pt(.752,1.561,.393),[.033,.031,.011],palm,blaze,7);
    for(let j=0;j<5;j++){
      const f=j/4,x=.697+.104*f,y=1.604+.015*Math.sin(f*Math.PI);
      const h=j? .085+.025*Math.sin(f*Math.PI) : .057;
      shell.sweep([row(x,y,.352,.017),row(x+(f-.5)*.045,y+h*.61,.373,.014),
        row(x+(f-.5)*.059,y+h,.412,.008),row(x+(f-.5)*.039,y+h-.013,.43,.003)],5,
        t=>t>.64?black:ash,palm);
    }
    shell.sweep([row(.718,1.519,.386,.006),row(.754,1.554,.393,.008),
      row(.796,1.612,.359,.003)],5,ember,palm);
  }
  // One continuous, wind-lifted cloak. An offset wave in the hem creates
  // unequal lengths of fabric instead of a perfectly straight edge.
  const shade=new T.Color(),low=new T.Color(rust),high=new T.Color(copper);
  for(let i=0;i<=14;i++){
    const v=i/14;
    for(let j=0;j<=34;j++) {
      const u=j/34,f=u*2-1;
      const ripple=Math.sin(u*37.699+v*2.37)*(.032+.056*v);
      const fray=.114*Math.sin(j*17)+.061*Math.cos(j*5);
      const p=V(f*(.266+v*.546)+.347*v*v,
        1.632-.105*Math.abs(f)-v*(1.41-.307*f*f-v**4*fray),
        -.157-.298*v-.739*v*v+.301*f*f+ripple);
      const weight:Weight=v<.45?[spine,mantle,ease(v*3.2)]:[mantle,hem,ease((v-.45)*2.12)];
      shade.copy(low).lerp(high,.273+.152*Math.sin(u*37.699)+.11*Math.cos(v*7.7+u*29));
      if(i===13||j===1||j===33) shade.set(copper);
      if(i===14||j===0||j===34) shade.set(rust);
      const ix=shell.add(p,shade,weight,u,v);
      if(i&&j) shell.quad(ix-36,ix-1,ix,ix-35);
    }
  }
  // The hood turns inward around a shadowed face. Sculpt the lip separately
  // from the cheekbones so the red eye marks remain legible from the air.
  rings([[0,1.54,.014,.281,.193],[0,1.616,.019,.237,.187],[0,1.698,.011,.211,.168]],spine,rust,14);
  rings([[0,1.561,.021,.28,.21],[0,1.586,.021,.263,.203]],spine,copper,14);
  shell.ellipsoid([0,1.541,.236],[.054,.079,.024],spine,trim,8,[0,0,0],.795);
  shell.ellipsoid([0,1.548,.25],[.03,.052,.018],spine,ember,7);
  for(let i=0;i<4;i++) {
    const y=1.218+.054*i;
    shell.sweep([[-.13,y+.053,.166,.009],[0,y,.201,.012],[.13,y+.053,.166,.009]],5,
      i%2?hide:copper,spine,{sub:2});
  }
  shell.ellipsoid([0,1.803,-.007],[.185,.212,.202],hood,black,12);
  const profile=[
    [.024,.056,-.243],[.143,.168,-.17],[.222,.23,-.051],[.217,.248,.068],
    [.179,.204,.171],[.168,.19,.186],[.146,.171,.168],[.139,.158,.126]
  ];
  for(let i=0;i<profile.length;i++) {
    const [w,h,z]=profile[i];
    for(let j=0;j<=24;j++) {
      const u=j/24,phi=TAU*u,up=Math.cos(phi);
      const peak=Math.max(0,up)**8;
      const crease=Math.sin(phi*9+i*.371)*.011*ease((7-i)*.63);
      const p=V((w+crease)*Math.sin(phi),1.788+(h+crease)*up+.049*peak,.012+z+(.098*up+.087*peak)*ease((i-2)/3));
      const c=i===5?copper:i===4?cloak:i>5?black:Math.sin(phi*4)>.68?rust:cloak;
      const ix=shell.add(p,c,hood,u,i/7);
      if(i&&j)shell.quad(ix-26,ix-1,ix,ix-25);
    }
  }
  const inside=shell.add(V(0,1.784,.054),black,hood,.5,.5);
  for(let i=0;i<24;i++)shell.triangle(inside,inside-25+i,inside-24+i);
  shell.ellipsoid([0,1.773,.136],[.109,.151,.117],hood,shadow,16,[-.156,0,0],.877);
  rings([[0,1.695,.149,.068,.079],[0,1.732,.155,.085,.09],
    [0,1.769,.151,.103,.101],[0,1.798,.149,.107,.087],[0,1.821,.145,.105,.093],
    [0,1.874,.115,.092,.098],[0,1.916,.08,.044,.053]],hood,sallow,12);
  shell.ellipsoid([0,1.858,.152],[.109,.066,.068],hood,shadow,12);
  shell.sweep([[-.115,1.819,.135,.012],[-.073,1.856,.214,.021],[0,1.868,.23,.023],
    [.072,1.857,.216,.021],[.115,1.813,.139,.011]],8,coal,hood,{sub:2});
  shell.ellipsoid([0,1.859,.237],[.018,.027,.009],hood,copper,7,[0,0,0],1.65);
  shell.sweep([[0,1.853,.224,.004],[0,1.791,.242,.012],[0,1.758,.271,.018],
    [0,1.747,.251,.015],[0,1.749,.236,.006]],8,(t,a)=>t>.66?shadow:Math.sin(a)>.63?ash:sallow,hood,{sub:2});

  rings([[0,1.598,.095,.19,.138],[0,1.66,.106,.167,.162],[0,1.711,.13,.12,.133],
    [0,1.761,.148,.108,.122]],hood,coal,14);
  for(let i=0;i<3;i++) {
    const y=1.671+i*.032;
    shell.sweep([[-.147,y-.018,.131,.014,.017],[-.098,y-.009,.231,.016,.029],
      [.008,y,.261,.018,.028],[.077,y+.011,.246,.016,.031],[.132,y+.018,.174,.014,.018]],8,
      (t,a)=>Math.cos(a)>.59?hide:coal,hood,{sub:2});
  }
  for(const s of sides){
    const row=(x:number,y:number,z:number,r:number):Ring=>[s*x,y,z,r];
    shell.ellipsoid([s*.058,1.782,.226],[.042,.034,.012],hood,sallow,9,[0,s*.42,s*.217]);
    shell.ellipsoid([s*.056,1.796,.231],[.044,.023,.015],hood,black,9,[0,s*.419,s*.141]);
    shell.ellipsoid([s*.051,1.795,.246],[.026,.009,.006],hood,ember,10,[0,s*.374,s*.173]);
    shell.ellipsoid([s*.051,1.795,.25],[.011,.009,.004],hood,blaze,9,[0,s*.374,s*.173]);
    shell.ellipsoid([s*.051,1.795,.254],[.005,.007,.003],hood,black,7);
    shell.sweep([row(.019,1.809,.243,.004),row(.059,1.811,.247,.006),row(.094,1.815,.214,.001)],6,sallow,hood);
    shell.sweep([row(.019,1.793,.238,.003),row(.053,1.778,.244,.004),row(.091,1.797,.22,.001)],6,shadow,hood);
    shell.sweep([row(.015,1.813,.237,.005),row(.057,1.827,.24,.008),row(.102,1.834,.192,.002)],
      6,black,hood,{sub:2});
    shell.sweep([row(.051,1.792,.25,.003),row(.061,1.773,.244,.002),row(.056,1.762,.248,.002),
      row(.067,1.743,.233,.001)],5,ember,hood);
    shell.sweep([row(.069,1.803,.241,.002),row(.084,1.816,.217,.003),row(.101,1.841,.176,.001)],5,ember,hood);
    shell.sweep([row(.162,1.663,.061,.032),row(.196,1.575,.155,.036),row(.062,1.547,.224,.016)],7,copper,spine);
  }
  art.bones[0].updateMatrixWorld(true);
  const skeleton=new T.Skeleton(art.bones);
  const mesh=shell.mesh(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.58,metalness:.11}),skeleton,false);
  return {mesh,art,hood,spine,mantle,hem,arms};
}

function dress(mat:T.MeshStandardMaterial,death:T.Uniform<number>) {
  mat.customProgramCacheKey=()=> 'venin-mantle';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.ashAge=death;
    const vary='varying vec3 cloth;\n';
    shader.vertexShader=vary+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncloth=position;');
    shader.fragmentShader=vary+'uniform float ashAge;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 weave = vec3(dot(cloth,vec3(1.,.37,.56)),dot(cloth,vec3(.23,1.,-.5)),cloth.z);
      float grain = sin(weave.x*126.3)*cos(weave.y*92.1+weave.z*39.1);
      float soot = sin(weave.x*21.4+grain*.68)*sin(weave.y*31.8-weave.z*8.7);
      float life = cloth.y*.29+.15*soot+.09*grain+.277;
      if(ashAge>=0.&&life<ashAge) discard;
      float rim = pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),2.);
      float brass=smoothstep(.31,.74,vColor.r)*(1.-smoothstep(.83,1.1,vColor.r));
      float sparkle=max(0.,dot(normal,normalize(mat3(viewMatrix)*vec3(.18,.83,-.35))));
      outgoingLight *= .87+(.18*grain+.244*soot)/(1.+60.*fwidth(cloth.y));
      outgoingLight += brass*(.134+.96*pow(sparkle,4.))*vec3(.796,.457,.111);
      outgoingLight += vec3(.479,.043,.011)*rim+vec3(.067,.012,.007)*(1.-smoothstep(.11,1.48,cloth.y));
      outgoingLight += vec3(1.,.024,.007)*max(0.,vColor.r-1.);
      if(ashAge>=0.) outgoingLight+=vec3(3.31,.071,.017)*(1.-smoothstep(.0,.15,life-ashAge));
      #include <opaque_fragment>
    `);
  };
}

export function casters() {
  const {mesh,art,hood,spine,mantle,hem,arms}=sculpt();
  const parents=art.bones.map(b=>art.bones.indexOf(b.parent as T.Bone));
  return (id:number)=>{
    const group=new T.Group();
    group.name='Venin '+id;
    const bones=art.bones.map(b=>b.clone(false));
    for(let i=1;i<bones.length;i++) bones[parents[i]].add(bones[i]);
    const material=(mesh.material as T.MeshStandardMaterial).clone();
    const ash=new T.Uniform(-1);
    dress(material,ash);
    const skin=new T.SkinnedMesh(mesh.geometry,material);
    skin.bind(new T.Skeleton(bones,mesh.skeleton.boneInverses),new T.Matrix4());
    skin.boundingSphere=new T.Sphere(V(0,1,0),2.31);
    group.add(bones[0],skin);
    const hands=[V(),V()];
    function pose(t:number,age:number,selected:boolean,reduced:boolean,look:number,elevation:number) {
      const dead=age>=0;
      group.visible=age<.73;
      if(!group.visible) return;
      ash.value=dead?age*1.64:-1;
      const flicker=reduced?.37:1;
      const slump=dead?ease(age*2.63):0;
      const wind=flicker*Math.sin(t*3.37+id*1.816);
      const pulse=flicker*Math.sin(t*1.96+id*1.92);
      bones[spine].rotation.set(-.04-.09*slump+.039*pulse,.133*pulse+.428*look,.038*wind);
      bones[hood].rotation.set(-.04-.043*pulse-.49*slump-.482*elevation,.068*wind+.778*look,.083*slump-.031*look);
      bones[mantle].rotation.set(.152*wind,.137*pulse,-.079*wind);
      bones[hem].rotation.set(.264*wind+.147,.189*flicker*Math.sin(t*4.19+id),.071*wind);
      for(let i=0;i<2;i++){
        const {s,shoulder,elbow,palm}=arms[i];
        const lift=(selected?.147:0)+.244*s*pulse+.079*wind;
        bones[shoulder].rotation.set(-.187*s*pulse,-s*.186,s*(lift+.551*slump));
        bones[elbow].rotation.set(.174*s*wind,-s*(.128+.119*pulse),s*(.172*s*pulse-.249*slump));
        bones[palm].rotation.set(.197*s*wind,.117*pulse,.223*wind);
        bones[palm].localToWorld(hands[i].set(0,.132,.042));
      }
    }
    return {group,skin,hands,pose};
  };
}
