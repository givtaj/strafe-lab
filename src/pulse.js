import { createMesh } from './scene.js'

// A small, independent weapon pass in camera space. Tapered cross sections
// share a rail running toward the middle of the view.
function model(firing) {
  const { vertices, quad } = createMesh(1)
  const ink = 0x121a29, grip = 0x253448, shell = 0xd5e7ee, rail = 0x435574
  const glow = 0xbbff4c, amber = 0xff8631, ice = 0xe9ffff
  const oct = [[.72,1],[-.72,1],[-1,.66],[-1,-.66],[-.72,-1],[.72,-1],[1,-.66],[1,.66]]
  const point = (z,x,y) => [.257-.138*z+x*.75,-.246+.116*z+y*.78,-z]
  function piece(a,b,w,h,c,x=0,y=0,lamp=false,taper=1) {
    const ring = (d,k) => oct.map(([u,v]) => point(d,x+u*w*k,y+v*h*k))
    const lower = ring(a,1), upper = ring(b,taper)
    const kind = lamp ? 4 : 0
    for (let i=0; i<8; i++) {
      const j = (i+1)%8
      const u = oct[i][0]+oct[j][0], v = oct[i][1]+oct[j][1]
      const len = Math.hypot(u,v)
      quad(lower[i],upper[i],upper[j],lower[j],[u/len,v/len,0],c,kind)
      quad(lower[i],lower[j],point(a,x,y),point(a,x,y),[0,0,1],c,kind)
      quad(upper[j],upper[i],point(b,x,y),point(b,x,y),[0,0,-1],c,kind)
    }
  }

  piece(.13,.5,.081,.083,grip,0,-.017,false,.84)
  piece(.27,.75,.054,.056,ink)
  piece(.61,.765,.038,.045,rail)
  piece(.69,.733,.042,.049,ink)
  piece(.706,.718,.043,.05,glow,0,0,true)
  piece(.28,.65,.065,.059,shell,0,0,false,.87)
  for (const sign of [-1,1]) {
    const x = .059*sign
    piece(.23,.48,.025,.052,rail,x,-.003)
    piece(.255,.39,.026,.057,shell,x,0)
    piece(.385,.402,.026,.056,amber,x)
    piece(.403,.63,.009,.009,ink,x,.042)
    piece(.41,.612,.005,.006,glow,x,.048,true)
    piece(.515,.659,.024,.046,ink,x*.77,.013)
    piece(.535,.65,.017,.041,rail,x*.82,.023)
    piece(.534,.648,.007,.006,ice,x*.8,.064,true)
  }
  for (let j=0; j<5; j++) piece(.406+.022*j,.418+.022*j,.071,.02,grip,0,.027)
  piece(.354,.663,.047,.021,ink,0,.055,false,.87)
  piece(.381,.645,.014,.006,glow,0,.075,true)
  piece(.208,.365,.058,.04,ink,0,.052)
  piece(.226,.329,.046,.039,rail,0,.059)
  piece(.243,.312,.034,.008,ink,0,.094)
  for (let i=0; i<4; i++) piece(.25+i*.014,.258+i*.014,.023,.004,glow,0,.102,true)
  piece(.338,.387,.051,.035,amber,0,.058)
  piece(.368,.407,.038,.026,ink,0,.073)
  piece(.365,.398,.018,.004,glow,0,.095,true)

  // Glove and cuff supporting the front of the barrel.
  piece(.17,.48,.057,.061,rail,-.103,-.126,false,.78)
  piece(.375,.412,.057,.063,ink,-.103,-.119)
  piece(.404,.42,.058,.062,amber,-.103,-.119)
  piece(.438,.565,.064,.06,grip,-.069,-.071)
  for (let i=0; i<4; i++) {
    piece(.443+i*.028,.469+i*.028,.023,.038,ink,-.087,-.034)
  }
  if (firing) {
    piece(.76,.85,.047,.041,glow,0,0,true,1.4)
    piece(.845,1.28,.071,.077,ice,0,0,true,.03)
    piece(.77,1.06,.124,.012,glow,0,0,true,.01)
    piece(.77,1.12,.016,.115,glow,0,0,true,.01)
  }
  return new Float32Array(vertices)
}

const pulse = model(false), flash = model(true)
export function weapon(now, fired, stride, speed) {
  const age = Math.max(0,now-fired)
  const motion = Math.min(1,speed/7)
  const kick = Math.max(0,1-age/150)**2
  return { mesh:age < 52 ? flash : pulse, offset:[
    .009*motion*Math.sin(stride*2.35), -.017*kick-.008*motion*Math.sin(stride*4.7), -.067*kick,
  ] }
}
