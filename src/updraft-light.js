// Updraft uses the lab's projection, baked shadow map and actor vertices.
// All decorative motion lives in the shader. It cannot change a contact.
export const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world, n, tint, shadow;
in vec2 tex;
flat in int surface;
uniform vec3 eye;
uniform int progress;
uniform bool rooftop;
uniform float seconds;
uniform sampler2D stencil;
uniform sampler2DShadow depths;
out vec4 pixel;

const vec3 aqua = vec3(.18,.92,1.);
const vec3 gold = vec3(1.,.51,.13);
const vec3 ice = vec3(.78,.97,1.);
const vec3 plum = vec3(.90,.20,.43);

float hash(vec2 p) {
  vec3 v = fract(p.xyx * .1031);
  v += dot(v,v.yzx + 33.33);
  return fract((v.x+v.y)*v.z);
}
float band(float x, float centre, float radius) {
  float aa = max(fwidth(x),.0005);
  return 1.-smoothstep(radius-aa*.5,radius+aa*.5,abs(x-centre));
}
vec3 sky(vec3 ray) {
  if (rooftop) {
    vec3 sky = mix(vec3(1.,.51,.27),vec3(.49,.26,.56),smoothstep(.10,.51,ray.y));
    sky = mix(sky,vec3(.022,.048,.21),smoothstep(.42,.85,ray.y));
    // A banded solar disk above each end of the arena.
    float d = length(vec2(ray.x+.41*sign(ray.z),ray.y-.37));
    float bright = 1.-smoothstep(.136,.138,d);
    bright *= step(.22,fract(ray.y*57.)) + step(.45,ray.y);
    sky += vec3(.97,.48,.12)*exp(-d*6.);
    return mix(sky,vec3(1.,.99,.70),min(1.,bright));
  }
  vec3 dusk = mix(vec3(.74,.37,.45),vec3(.29,.26,.56),smoothstep(.07,.49,ray.y));
  vec3 base = mix(dusk,vec3(.022,.049,.18),smoothstep(.35,.91,ray.y));
  vec2 space = ray.xz/(ray.y+.28);
  vec2 grid = space*83.;
  float star = max(0.,1.-8.*length(fract(grid)-.5));
  base += .55*step(.91,hash(floor(grid)))*star;
  float ribbon = abs(space.y-.26*sin(space.x*2.7)-.84);
  base += vec3(.01,.26,.31)*exp(-ribbon*4.)*(.7+.3*sin(14.*space.x));
  return base;
}
vec3 beacon(int id) {
  return progress == id ? vec3(.89,1.,.14) : progress > id ? vec3(.21,1.,.73) : vec3(.75,.77,.95);
}
float light(vec3 p) {
  return 1./(1.+dot(p,p));
}

void main() {
  vec3 ray = world-eye;
  vec3 look = normalize(ray);
  if (surface==9) {
    pixel = vec4(sky(look),1.);
    return;
  }
  if (surface==14) {
    float r=length(tex*2.-1.);
    if (r>=1.) discard;
    pixel=vec4(.012,.02,.055,.62*(1.-smoothstep(.23,1.,r))*tint.r);
    return;
  }
  if (surface==15) {
    float rim=1.-abs(dot(n,look));
    if (rim<.55 && fract(world.y*19.)<.40) discard;
    pixel=vec4(.77,.59,1.,.32+.52*rim);
    return;
  }
  if (surface==4 || (surface>=5 && surface<=7)) {
    pixel=vec4(surface==4 ? tint : beacon(surface-5),1.);
    return;
  }
  if (surface==8) {
    float a=smoothstep(.15,.83,texture(stencil,tex).a);
    if (a<.01) discard;
    pixel=vec4(tint,a);
    return;
  }
  if (surface>=16) {
    vec2 p=tex*2.-1.;
    float r=length(p);
    if (r>1.) discard;
    float angle=r<.00001 ? 0. : atan(p.y,p.x);
    vec3 outColor;
    if (surface==17) {
      // The iris spins within the fixed ring of teeth on the north wall.
      float fan=fract(2.86479*(angle+seconds*.29)+r*.67);
      float vane=smoothstep(.08,.14,fan)*(1.-smoothstep(.77,.83,fan));
      outColor = vec3(.083,.064,.125)+vec3(.30,.122,.043)*vane*(.4+fan);
      outColor += gold*(.42*exp(-abs(r-.78)*9.)+.36*vane);
      outColor += vec3(1.,.66,.25)*(band(r,.80,.018)+band(r,.90,.009)+band(r,.41,.023));
      outColor += gold*exp(-r*r*5.)*1.72;
      outColor += vec3(1.,.94,.53)*(1.-smoothstep(.22,.31,r));
    } else {
      bool pad=surface==16;
      vec3 color=pad ? aqua : beacon(surface-18);
      float pulse=fract(seconds*1.18);
      float hatch=step(.24,fract(6.3662*angle));
      float signal=band(r,.96,.027)+band(r,.80,.062)*hatch+band(r,.66,.012);
      signal+=.42*band(r,.37+.31*pulse,.019)*(1.-pulse);
      outColor=vec3(.018,.035,.092)+color*(signal+.14+.12*exp(-r*r*4.));
      if (pad) {
        float v=p.y-abs(p.x)*.68;
        float motif=(band(v,-.37,.077)+band(v,-.10,.077)+band(v,.17,.077))*(1.-step(.37,abs(p.x)));
        outColor+=motif*ice*(1.+.21*sin(seconds*7.+v*6.));
      } else {
        outColor+=color*(band(abs(p.x)+abs(p.y),.38,.05)+band(r,.12,.08));
      }
    }
    pixel=vec4(outColor,1.);
    return;
  }

  vec3 base=tint;
  vec2 uv=abs(n.y)>.5 ? world.xz : vec2(abs(n.z)>.5 ? world.x : world.z,world.y);
  if (surface>0) {
    vec2 cell=uv/(surface==1 ? vec2(2.,1.4) : vec2(1.6,1.8));
    vec2 joint=abs(fract(cell+.5)-.5);
    float seam=max(band(joint.x,0.,.009),band(joint.y,0.,.009));
    float nail=band(length((joint-.052)*vec2(1.1,1.)),0.,.012);
    float grain=hash(floor(uv*95.));
    base*=1.-.35*seam-.36*nail;
    base*=.88+.12*hash(floor(cell))+.084*grain;
    if(surface==2 && n.y>.5) {
      vec2 panel=abs(fract(uv*.25+.5)-.5);
      base+=.072*(band(panel.y,0.,.006)+band(panel.x,0.,.006));
    }
  }
  float direct=max(0.,dot(n,normalize(vec3(-.78,1.,.54))));
  vec3 coord=shadow*.5+.5;
  coord.z-=.00065;
  if (max(abs(shadow.x),abs(shadow.y))<1.) direct*=texture(depths,coord);
  float occlusion=abs(n.y)>.5 ? 1. : .48+.52*smoothstep(0.,.86,world.y);
  vec3 ambient=vec3(.49,.54,.73)*(.91+.14*n.y);
  vec3 lit=base*(ambient+vec3(.53,.49,.59)*direct)*occlusion;

  // Low frequency spill from the two lift bays, service grilles and iris.
  vec3 p=vec3(abs(world.x),world.y,world.z);
  vec3 side=world.x<0. ? plum : aqua;
  if (rooftop) {
    vec3 hue = world.z < 0. ? aqua : vec3(1.,.36,.16);
    lit += .23*hue*light((abs(world)-vec3(0.,2.8,12.95))*vec3(.26,.65,1.));
    lit += .46*hue*light((abs(world)-vec3(5.35,1.,5.35))*.61);
    lit += .53*aqua*light((abs(world)-vec3(12.7,.1,10.))*.83);
    lit += .25*vec3(.99,.62,.22)*light(world*.44);
    lit += base*vec3(.24,.146,.11)*max(n.y,0.);
  } else {
    lit+=side*(.42*light((p-vec3(13.9,5.,-.5))*vec3(.71,.21,.10)));
    lit+=gold*(1.55*light((p-vec3(0.,10.8,-13.6))*.55));
    lit+=aqua*.46*light((p-vec3(0.,.25,7.1))*.87);
    lit+=aqua*.46*light((p-vec3(8.,3.9,-.75))*.87);
    lit+=aqua*.30*light((p-vec3(8.,.25,-5.15))*.9);
    lit+=gold*.25*light((p-vec3(4.65,.55,-.65))*.72);
  }
  if (surface==0) lit+=base*.28;
  if (surface==2 && n.y>.5) {
    float boundary=min(14.-p.x,14.-abs(p.z));
    lit*=.70+.30*smoothstep(0.,1.,boundary);
    if(world.y<.1) lit*=.73+.27*smoothstep(1.8,3.8,abs(world.z+.6));
  }
  float mist=1.-exp(-.00031*dot(ray,ray));
  pixel=vec4(mix(lit,vec3(.32,.33,.57),mist),1.);
}`
