const amber = 0xff912e, teal = 0x20ebe0, light = 0xf2fbf9, dark = 0x142535, trim = 0x365464
const rim = [[1,.53],[.58,1],[-.58,1],[-1,.53],[-1,-.53],[-.58,-1],[.58,-1],[1,-.53]]
const blend = (a,b,f) => a.map((v,i) => v + (b[i]-v)*f)
function unit(x,y,z) {
  const size = Math.hypot(x,y,z) || 1
  return [x/size,y/size,z/size]
}

// One reusable vertex stream per viewport. Parts are bevelled prisms along
// joint pairs in a local, Y-up frame. Face normals rotate with the runner.
export function figures(world) {
  const { pickups } = world
  let data = new Float32Array(12 * 8192), n, origin, cos, sin, ghost
  function at(p, yaw = 0, recorded = false) {
    origin = p
    cos = Math.cos(yaw)
    sin = Math.sin(yaw)
    ghost = recorded
  }
  function face(a,b,c,d,normal,color,kind=0) {
    if (data.length < n + 72) {
      const larger = new Float32Array(data.length * 2)
      larger.set(data)
      data = larger
    }
    const nx = normal[0]*cos-normal[2]*sin, nz = normal[0]*sin+normal[2]*cos
    const r = (color >> 16)/255, g = (color >> 8 & 255)/255, blue = (color & 255)/255
    function add(p,u,v) {
      data[n++] = origin.x + p[0]*cos - p[2]*sin
      data[n++] = origin.y + p[1]
      data[n++] = origin.z + p[0]*sin + p[2]*cos
      data[n++] = nx
      data[n++] = normal[1]
      data[n++] = nz
      data[n++] = r
      data[n++] = g
      data[n++] = blue
      data[n++] = ghost ? 15 : kind
      data[n++] = u
      data[n++] = v
    }
    add(a,0,1); add(b,1,1); add(c,1,0)
    add(a,0,1); add(c,1,0); add(d,0,0)
  }

  function part(a,b,w,d,color,kind=0,taper=1) {
    const axis = unit(b[0]-a[0], b[1]-a[1], b[2]-a[2])
    const [x,y,z] = axis
    const u = Math.abs(z) > .999 ? [1,0,0] : unit(y,-x,0)
    const v = [u[1]*z,-u[0]*z,u[0]*y-u[1]*x]
    const cross = (i,j) => [u[0]*i+v[0]*j,u[1]*i+v[1]*j,v[2]*j]
    const offsets = rim.map(([i,j]) => cross(i*w/2,j*d/2))
    const lower = offsets.map(o => [a[0]+o[0],a[1]+o[1],a[2]+o[2]])
    const upper = offsets.map(o => [b[0]+o[0]*taper,b[1]+o[1]*taper,b[2]+o[2]*taper])
    for (let i=0; i<8; i++) {
      const j = (i+1)%8
      const normal = unit(...cross(rim[i][0]+rim[j][0],rim[i][1]+rim[j][1]))
      face(lower[i],lower[j],upper[j],upper[i],normal,color,kind)
    }
    for (let i=1; i<=5; i+=2) {
      face(lower[0],lower[i],lower[i+1],lower[i+2],[-x,-y,-z],color,kind)
      face(upper[0],upper[i],upper[i+1],upper[i+2],axis,color,kind)
    }
  }

  function ring(radius,width,color) {
    const point = (angle,r) => [r*Math.cos(angle),.024,r*Math.sin(angle)]
    for (let i=0; i<24; i++) {
      const a = i*Math.PI/12, b = a + Math.PI/12
      face(point(a,radius),point(b,radius),point(b,radius-width),point(a,radius-width),[0,1,0],color,4)
    }
  }

  function gem(y,size,color) {
    const edge = [[size,y,0],[0,y,size],[-size,y,0],[0,y,-size]]
    for (let i=0; i<4; i++) {
      const a = edge[i], b = edge[(i+1)%4]
      face(a,b,[0,y+size*1.35,0],a,[0,1,0],i%2 ? light : color,4)
      face(a,b,[0,y-size*1.35,0],a,[0,-1,0],color,4)
    }
  }

  function runner(p, color, recorded = false, armed = false) {
    if (!p) return
    if (!recorded) {
      let floor = 0
      for (const { min, max } of world.solids) {
        if (p.x >= min[0] && p.x <= max[0] && p.z >= min[2] && p.z <= max[2] &&
            max[1] <= p.y + .01) floor = Math.max(floor,max[1])
      }
      at({ x:p.x, y:floor+.022, z:p.z })
      const fade = Math.max(.25, 1-(p.y-floor)*.6)
      face([-.59,0,.4],[.59,0,.4],[.59,0,-.4],[-.59,0,-.4],
        [0,1,0],Math.round(fade*255)<<16,14)
    }
    at(p,p.yaw,recorded)
    const speed = Math.hypot(p.vx,p.vz), pace = Math.min(1,speed/6)
    const sx = (p.vx*cos + p.vz*sin) / (speed || 1)
    const sz = (p.vz*cos - p.vx*sin) / (speed || 1)
    const phase = p.stride * Math.PI / 1.56, jumping = !p.grounded
    const bob = jumping ? -.07 : pace*(.036*Math.abs(Math.sin(phase))-.025)
    const lean = sz * pace * .105
    const hub = [0,.9+bob,0], chest = [0,1.4+bob,lean]
    part([0,.81+bob,0],[0,1.14+bob,lean*.4],.35,.27,dark,0,.86)
    part([0,.93+bob,0],[0,1+bob,0],.37,.28,trim)
    part([0,1.06+bob,lean*.4],chest,.32,.27,color,0,1.48)
    part([0,1.28+bob,lean-.016],[0,1.41+bob,lean],.45,.38,dark,0,1.08)
    part([0,1.32+bob,lean-.02],[0,1.37+bob,lean-.02],.47,.405,color,4)
    part([0,1.36+bob,lean],[0,1.55+bob,lean],.21,.2,trim)
    // Helmet shell, inset glass and horizontal light strip.
    const head = (y,z=0) => [0,y+bob,lean+z-.045]
    part(head(1.48),head(1.72),.24,.26,dark,0,1.25)
    part(head(1.60,-.018),head(1.74),.338,.325,color,0,.84)
    part(head(1.74),head(1.79),.285,.279,light,0,.66)
    part(head(1.545,-.083),head(1.66,-.08),.285,.246,0x091928)
    part(head(1.575,-.101),head(1.614,-.101),.27,.23,color,4)
    // Pack with a vertical position light on the back.
    part([0,1.05+bob,lean+.17],[0,1.42+bob,lean+.19],.265,.15,trim)
    part([0,1.13+bob,lean+.25],[0,1.36+bob,lean+.27],.105,.04,color,4)
    for (const sign of [-1,1]) {
      const swing = jumping ? .48*sign : Math.sin(phase)*pace*sign
      const lift = jumping ? .2+.1*sign : Math.max(0,Math.cos(phase)*sign)*pace*.29
      const hip = [sign*.105,hub[1],0]
      const ankle = [sign*.125+sx*swing*.31,.106+lift,sz*swing*.38+lift*.32]
      const knee = blend(hip,ankle,.5)
      knee[2] -= .078+lift*.68
      part(hip,knee,.18,.196,trim,0,.8)
      part(blend(hip,knee,.18),blend(hip,knee,.65),.201,.212,color,0,.8)
      part(knee,ankle,.165,.166,dark,0,.73)
      part(blend(knee,ankle,.14),blend(knee,ankle,.72),.18,.19,light,0,.71)
      const foot = (y,z) => [ankle[0],ankle[1]+y,ankle[2]+z]
      part(foot(-.1,-.05),foot(.022,-.035),.188,.31,dark,0,.88)
      part(foot(-.1,-.05),foot(-.065,-.05),.195,.318,color,4)
      const shoulder = [sign*.263,1.34+bob,lean]
      const elbow = [sign*.335,1.067+bob,lean+.057+swing*.19]
      const hand = [sign*.29, .938+bob+pace*.18-swing*.09,lean-.142+swing*.25]
      if (armed) {
        elbow[2] = lean-.09
        hand[0] = sign < 0 ? .045 : .155
        hand[1] = 1.26+bob
        hand[2] = lean-(sign < 0 ? .55 : .32)
      }
      part(shoulder,elbow,.136,.152,dark)
      part([sign*.253,1.43+bob,lean],blend(shoulder,elbow,.45),.204,.238,color,0,.9)
      part(elbow,hand,.149,.158,light,0,.77)
      part(blend(elbow,hand,.68),hand,.135,.137,color,4)
      part(hand,[hand[0],hand[1]-.11,hand[2]-.044],.137,.147,dark)
    }
    if (armed) {
      const rail = t => [.132,1.34+bob+t*Math.sin(p.pitch),lean-.24-t*Math.cos(p.pitch)]
      part(rail(-.09),rail(.54),.17,.155,dark)
      part(rail(.11),rail(.29),.189,.17,color)
      part(rail(.47),rail(.51),.18,.172,color,4)
    }
    if (!recorded) gem(2.035,.10,color)
  }

  function build(other, bot, ghostPose) {
    n = 0
    for (const [i, pickup] of pickups.entries()) {
      if (i === 2 && world.pads.length) continue
      at(pickup)
      const active = bot.target === i
      ring(.39,.052,active ? amber : 0x496074)
      if (active) gem(.39,.152,amber)
    }
    if (bot.blocked) {
      at({ x:0, y:.021, z:pickups[0].z })
      const length = Math.floor((pickups[1].x-.5)/.26)
      for (let i=-length; i<=length; i++) {
        const x = i*.26
        face([x,0,.11],[x+.13,0,.11],[x+.25,0,-.11],[x+.12,0,-.11],[0,1,0],0xff5d46,4)
      }
    }
    runner(other,teal)
    runner(bot,amber)
    if (ghostPose) runner(ghostPose,0xc3a3ff,true)
    return data.subarray(0,n)
  }
  // The online arena uses the same articulated bodies without the
  // navigation experiment's pickup markers or translucent recording.
  build.party = (players, eye, frag, colors, traces, tick) => {
    n = 0
    for (const p of players) {
      if (!p || p.out || p.finish || p.id === eye.id || Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z) < .51) continue
      runner(p,colors[p.id],false,frag)
      if (p.shield > tick) ring(.55,.085,light)
    }
    at({ x:0, y:0, z:0 })
    for (const shot of traces) {
      const delta = tick-shot.tick
      if (delta > 10 || delta < 0) continue
      const color = colors[shot.by]
      const a = shot.from.slice(), b = shot.end
      a[1] -= .21
      const radius = .034*(1-delta/12)
      if (shot.by !== eye.id) part(a,b,radius,radius,color,4)
      // Tiny sparks at the first impact, with the same depth test as players.
      for (let i=0; i<5; i++) {
        const angle = 2.4*i+shot.tick
        const tip = t => [b[0]+Math.cos(angle)*t,b[1]+(i*.27-.35)*t,b[2]+Math.sin(angle)*t]
        part(tip(delta*.027),tip(delta*.027+.11),radius,radius,i%2 ? light : color,4,.3)
      }
    }
    return data.subarray(0,n)
  }
  return build
}
