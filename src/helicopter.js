import { TAU, clamp } from './math.js';

export function drawHelicopter(ctx, { rotorAngle, rotorSpeed, damaged, crashing, worldTime }) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Landing skids and their support struts.
  ctx.strokeStyle = '#17364e';
  ctx.lineWidth = 5.5;
  for (const side of [-1, 1]) {
    const rail = 24 * side;
    ctx.beginPath();
    ctx.moveTo(rail - side * 3, -25);
    ctx.quadraticCurveTo(rail, -22, rail, -12);
    ctx.lineTo(rail, 34);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rail, -7);
    ctx.lineTo(side * 15, 1);
    ctx.moveTo(rail, 24);
    ctx.lineTo(side * 11, 15);
    ctx.stroke();
  }

  // Tail boom, stabilizer and tail rotor.
  const tail = ctx.createLinearGradient(-10, 20, 12, 61);
  tail.addColorStop(0, '#f9a775');
  tail.addColorStop(1, '#974747');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-11, 13);
  ctx.lineTo(11, 13);
  ctx.lineTo(5, 63);
  ctx.lineTo(-3, 66);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c8e8ec';
  ctx.beginPath();
  ctx.moveTo(-22, 43);
  ctx.lineTo(-7, 40);
  ctx.lineTo(21, 47);
  ctx.lineTo(16, 51);
  ctx.lineTo(-19, 49);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.translate(8, 59);
  ctx.scale(0.53, 1);
  ctx.rotate(rotorAngle * 2.8);
  ctx.strokeStyle = '#dcecf0';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(11, 0);
  ctx.moveTo(0, -11);
  ctx.lineTo(0, 11);
  ctx.stroke();
  ctx.restore();

  // Fuselage and a wraparound windshield.
  const shell = ctx.createLinearGradient(-24, -30, 21, 32);
  shell.addColorStop(0, '#fff6d7');
  shell.addColorStop(0.29, '#ffd698');
  shell.addColorStop(0.63, '#f18657');
  shell.addColorStop(1, '#913848');
  ctx.fillStyle = shell;
  ctx.strokeStyle = '#642e45';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, -39);
  ctx.bezierCurveTo(-16, -39, -23, -24, -23, -6);
  ctx.quadraticCurveTo(-23, 21, -11, 30);
  ctx.quadraticCurveTo(1, 35, 11, 29);
  ctx.quadraticCurveTo(23, 20, 23, -6);
  ctx.bezierCurveTo(23, -25, 15, -39, 0, -39);
  ctx.fill();
  ctx.stroke();

  const glass = ctx.createLinearGradient(-15, -32, 17, -5);
  glass.addColorStop(0, '#c7fbff');
  glass.addColorStop(0.43, '#4894b0');
  glass.addColorStop(1, '#132e53');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.bezierCurveTo(-12, -34, -18, -23, -19, -9);
  ctx.quadraticCurveTo(0, -16, 19, -9);
  ctx.bezierCurveTo(18, -23, 12, -34, 0, -34);
  ctx.fill();
  ctx.strokeStyle = '#d9f7fb';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0, -33);
  ctx.lineTo(0, -14);
  ctx.moveTo(-18, -3);
  ctx.lineTo(-18, 13);
  ctx.moveTo(18, -3);
  ctx.lineTo(18, 13);
  ctx.stroke();

  ctx.fillStyle = '#3a4354';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 10, 16, 3, 5, -side * 0.21, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#582e40';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('05', 0, 27);

  const beacon = Math.sin(worldTime * (damaged ? 13 : 7)) > 0;
  ctx.fillStyle = beacon ? '#ff4f68' : '#832e4d';
  ctx.beginPath();
  ctx.arc(-19, 17, 2.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = beacon ? '#75fff3' : '#368c97';
  ctx.beginPath();
  ctx.arc(19, 17, 2.6, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -3);
  ctx.scale(1, 0.49);
  const blur = clamp(rotorSpeed / 37, 0, 1);
  if (blur > 0.05) {
    ctx.fillStyle = 'rgba(194,236,246,' + blur * 0.14 + ')';
    ctx.strokeStyle = 'rgba(234,251,255,' + blur * 0.36 + ')';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 59, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ctx.rotate(rotorAngle);
  for (let blade = 0; blade < 3; blade++) {
    ctx.rotate(TAU / 3);
    ctx.fillStyle = crashing ? '#5d6872' : 'rgba(39,66,86,' + (1 - blur * 0.35) + ')';
    ctx.beginPath();
    ctx.moveTo(3, -2);
    ctx.lineTo(56, -5);
    ctx.lineTo(60, -2);
    ctx.lineTo(57, 3);
    ctx.lineTo(6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f5ce85';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(54, -4.5);
    ctx.lineTo(55, 2.7);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#d9e7eb';
  ctx.beginPath();
  ctx.arc(0, -3, 4.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}
