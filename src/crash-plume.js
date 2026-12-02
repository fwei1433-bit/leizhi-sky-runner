import { TAU, clamp, rand } from './math.js';

// Screen-space particles share the impact point and use its projected ground plane.
export function makeCrashPlume(scale, drift = 0) {
  const particles = [];
  function emit(kind, count, velocity, size, life, delay = 0) {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1;
      const [vx, vy] = velocity(side);
      const lifespan = rand(...life);
      particles.push({ kind, x: rand(-7,7)*scale, y: rand(-4,0)*scale, vx: (vx+drift)*scale, vy: vy*scale,
        size: rand(...size)*scale, age: -rand(0,delay), lifespan, spin:rand(-7,7), angle:rand(0,TAU),
        phase:rand(0,TAU), ground:rand(0,15)*scale, bounces:0, index:i });
    }
  }
  emit('dust', 16, s=>[s*rand(100,280),-rand(7,32)], [7,17],[0.85,1.45],0.08);
  emit('billow', 24, s=>[s*rand(48,186),-rand(120,330)], [18,34],[1.05,1.85],0.27);
  emit('flame', 19, s=>[s*rand(55,216),-rand(105,292)], [18,34],[0.42,0.92],0.19);
  emit('shard', 13, s=>[s*rand(67,236),-rand(125,298)], [3,7],[1.22,1.87]);
  emit('cinder', 52, s=>[s*rand(85,365),-rand(52,380)], [0.9,2.5],[0.47,1.34],0.08);
  return { particles, scale, age:0 };
}

export function advanceCrashPlume(plume, dt) {
  plume.age += dt;
  const scale = plume.scale;
  for (const p of plume.particles) {
    p.age += dt;
    if (p.age <= 0 || p.age >= p.lifespan) continue;
    const step = Math.min(dt,p.age);
    const solid = p.kind === 'shard' || p.kind === 'cinder';
    p.angle += p.spin * step;
    p.vx *= Math.exp(-(solid ? 0.64 : 2.8)*step);
    if (solid) p.vy += 420*scale*step;
    else {
      p.vy *= Math.exp(-1.45*step);
      p.vy -= (p.kind === 'dust' ? 4 : 38)*scale*step;
      p.vx += Math.sin(p.age*5+p.phase)*23*scale*step;
    }
    p.x += p.vx*step;
    p.y += p.vy*step;
    if (solid && p.y >= p.ground && p.vy > 0) {
      p.y = p.ground;
      if (p.bounces === 0 && p.vy > 24*scale) {
        p.vy *= -0.28; p.vx *= 0.62; p.spin *= -0.47; p.bounces++;
      } else { p.vy=0; p.vx*=Math.exp(-12*step); p.spin=0; }
    }
  }
}

function oval(ctx,x,y,rx,ry,color) {
  ctx.fillStyle=color;
  ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,TAU); ctx.fill();
}

const shardColors = ['#f0976f','#3f5b67','#b6dbda','#e9cd98'];
export function drawCrashPlume(ctx, plume, x, y) {
  ctx.save();
  ctx.translate(x,y);
  const flash = clamp(1-plume.age/0.32,0,1);
  const wave = Math.min(1,plume.age/0.58);
  const radius = (12 + 193*(1-(1-wave)**3))*plume.scale;
  ctx.strokeStyle='rgba(255,232,178,'+((1-wave)*0.85)+')';
  ctx.lineWidth=Math.max(0.4, (4-3*wave)*plume.scale);
  ctx.beginPath(); ctx.ellipse(0,4,radius,radius*0.23,0,0,TAU); ctx.stroke();
  if (flash>0) {
    const glow=ctx.createRadialGradient(0,0,0,0,0,135*plume.scale);
    glow.addColorStop(0,'rgba(255,251,207,'+flash+')');
    glow.addColorStop(0.32,'rgba(255,181,88,'+flash*0.7+')');
    glow.addColorStop(1,'rgba(255,129,48,0)');
    ctx.fillStyle=glow;
    ctx.fillRect(-135*plume.scale,-135*plume.scale,270*plume.scale,270*plume.scale);
  }
  // Curved jets briefly connect the hot core to the fragments thrown up by impact.
  if (plume.age < 0.57) {
    const t=plume.age/0.57, reach=Math.sin(t*Math.PI*0.66)*plume.scale;
    ctx.save(); ctx.globalAlpha=(1-t)**1.3;
    for (let i=0;i<8;i++) {
      const ang=-(0.17+i*0.39), len=82+36*Math.sin(8*i+1);
      const dx=Math.cos(ang)*len*reach, dy=Math.sin(ang)*len*reach;
      ctx.lineCap='round';
      for (const [color,line] of [['#f28e46',4],['#fff0a3',1.5]]) {
        ctx.strokeStyle=color; ctx.lineWidth=line*plume.scale*(1-t)+0.45;
        ctx.beginPath(); ctx.moveTo(dx*0.25,dy*0.24);
        ctx.quadraticCurveTo(dx*0.70,dy*0.80,dx,dy+12*t*t); ctx.stroke();
      }
    }
    ctx.restore();
  }
  // Emit order is back to front: ground dust, smoke, flames, flying metal and sparks.
  for (const p of plume.particles) {
    if (p.age<=0 || p.age>=p.lifespan) continue;
    const t=p.age/p.lifespan, alpha=clamp((1-t)*3,0,1);
    ctx.save(); ctx.translate(p.x,p.y);
    if (p.kind==='shard') {
      ctx.rotate(p.angle); ctx.globalAlpha=alpha;
      ctx.scale(p.size,p.size);
      ctx.fillStyle=shardColors[p.index%4]; ctx.strokeStyle='#483f4c'; ctx.lineWidth=0.19;
      ctx.beginPath(); ctx.moveTo(-1.4,-0.34); ctx.lineTo(0.78,-0.53); ctx.lineTo(1.22,0.12);
      ctx.lineTo(-0.74,0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle='#ffe8bd'; ctx.beginPath(); ctx.moveTo(-0.95,-0.33);
      ctx.lineTo(0.7,-0.46); ctx.stroke();
    } else if (p.kind==='cinder') {
      ctx.globalAlpha=alpha; ctx.lineCap='round'; ctx.lineWidth=p.size;
      ctx.strokeStyle=t<0.44 ? '#fff3ad' : '#ed8b55';
      ctx.beginPath(); ctx.moveTo(-p.vx*0.035,-p.vy*0.035); ctx.lineTo(0,0); ctx.stroke();
    } else {
      const flame=p.kind==='flame', dust=p.kind==='dust';
      const r=p.size*(0.50+1.12*Math.sin(Math.min(1,t*1.18)*Math.PI/2));
      ctx.globalAlpha=alpha*Math.min(1,p.age*16)*(flame ? 0.96 : dust ? 0.48 : 0.77);
      ctx.scale(r, r*(dust ? 0.47 : 1));
      ctx.rotate(0.2*Math.sin(p.phase+p.age*2));
      const shadow=flame ? (t<0.58 ? '#e45532' : '#a95449') : dust ? '#b2999a' : '#574f60';
      const light=flame ? (t<0.43 ? '#fff4b5' : '#ffc35c') : dust ? '#e5c3a2' : '#a58e8e';
      if (dust) {
        oval(ctx,0,0,1,0.77,shadow);
        oval(ctx,-0.16,-0.19,0.77,0.59,light);
      } else {
        // Offset lobes and a pinched base give flames a direction of travel.
        ctx.beginPath(); ctx.moveTo(0.13,0.97);
        ctx.bezierCurveTo(-0.23,0.60,-1.13,0.72,-1.04,-0.02);
        ctx.bezierCurveTo(-1.31,-0.33,-0.86,-0.89,-0.54,-0.82);
        ctx.bezierCurveTo(-0.48,-1.32,0.22,-1.22,0.42,-0.90);
        ctx.bezierCurveTo(0.88,-1.02,1.15,-0.39,0.91,-0.10);
        ctx.bezierCurveTo(1.03,0.38,0.43,0.51,0.13,0.97);
        ctx.closePath();
        const paint=ctx.createRadialGradient(-0.35,-0.65,0.05,0,0,1.28);
        paint.addColorStop(0,light);
        paint.addColorStop(0.50,flame ? '#ffab42' : '#897783');
        paint.addColorStop(0.72,flame ? '#f97d37' : '#736573');
        paint.addColorStop(1,shadow);
        ctx.fillStyle=paint; ctx.fill();
        ctx.strokeStyle=flame ? 'rgba(168,71,55,.55)' : 'rgba(67,60,79,.32)';
        ctx.lineWidth=0.046; ctx.stroke();
        ctx.strokeStyle=flame ? 'rgba(255,247,181,.86)' : 'rgba(248,202,158,.52)';
        ctx.lineCap='round'; ctx.lineWidth=0.07;
        ctx.beginPath(); ctx.moveTo(-0.87,-0.46); ctx.quadraticCurveTo(-0.74,-0.79,-0.50,-0.73);
        ctx.moveTo(-0.32,-0.9); ctx.quadraticCurveTo(-0.03,-1.10,0.22,-0.90); ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
