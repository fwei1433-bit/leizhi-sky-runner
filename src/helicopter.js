import { TAU, clamp } from './math.js';

export function drawHelicopter(ctx, { rotorAngle, rotorSpeed, damaged, crashing, worldTime }) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Landing skids and their support struts.
  ctx.strokeStyle = '#303638';
  ctx.lineWidth = 5.5;
  for (const side of [-1, 1]) {
    const rail = 24 * side;
    ctx.beginPath();
    ctx.moveTo(rail - side * 3, -25);
    ctx.quadraticCurveTo(rail, -22, rail, -12);
    ctx.lineTo(rail, 34);
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle = '#929993';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(rail - 1, -18);
    ctx.lineTo(rail - 1, 31);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(rail, -7);
    ctx.lineTo(side * 15, 1);
    ctx.moveTo(rail, 24);
    ctx.lineTo(side * 11, 15);
    ctx.stroke();
  }

  // Tail boom, stabilizer and tail rotor.
  const tail = ctx.createLinearGradient(-10, 0, 10, 0);
  tail.addColorStop(0, '#656c68');
  tail.addColorStop(0.38, '#dddcd1');
  tail.addColorStop(0.61, '#949992');
  tail.addColorStop(1, '#343d3f');
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(-12, 17);
  ctx.quadraticCurveTo(-8, 41, -3, 65);
  ctx.lineTo(4, 66);
  ctx.quadraticCurveTo(7, 43, 12, 17);
  ctx.closePath();
  ctx.fill();

  // Horizontal stabilizer, elevator seam and vertical fin.
  ctx.fillStyle = '#a5aca4';
  ctx.beginPath();
  ctx.moveTo(-24, 46);
  ctx.lineTo(-10, 39);
  ctx.lineTo(9, 40);
  ctx.lineTo(24, 47);
  ctx.lineTo(19, 51);
  ctx.lineTo(-19, 50);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#515a55';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-21, 48);
  ctx.lineTo(20, 49);
  ctx.stroke();

  ctx.fillStyle = '#e05a57';
  ctx.beginPath();
  ctx.moveTo(-2, 65);
  ctx.lineTo(5, 46);
  ctx.lineTo(12, 49);
  ctx.lineTo(9, 63);
  ctx.lineTo(4, 70);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e2a283';
  ctx.beginPath();
  ctx.moveTo(5, 47);
  ctx.lineTo(1, 59);
  ctx.stroke();
  ctx.save();
  ctx.translate(9, 57);
  ctx.scale(0.46, 1);
  ctx.rotate(rotorAngle * 2.8);
  ctx.fillStyle = '#495154';
  for (let blade = 0; blade < 4; blade++) {
    ctx.rotate(TAU / 4);
    ctx.fillRect(1, -1.2, 10, 2.4);
    ctx.fillStyle = '#e4c887';
    ctx.fillRect(9, -1.2, 2, 2.4);
    ctx.fillStyle = '#495154';
  }
  ctx.restore();
  ctx.fillStyle = '#d7d8cc';
  ctx.beginPath();
  ctx.arc(9, 57, 1.75, 0, TAU);
  ctx.fill();

  // Fuselage and a wraparound windshield.
  const shell = ctx.createLinearGradient(-24, -30, 21, 32);
  shell.addColorStop(0, '#fff4ce');
  shell.addColorStop(0.29, '#ffdfaa');
  shell.addColorStop(0.63, '#d89f7d');
  shell.addColorStop(1, '#77506a');
  ctx.fillStyle = shell;
  ctx.strokeStyle = '#333936';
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

  // Painted rescue band follows the taper of the cabin.
  ctx.fillStyle = '#ee6855';
  ctx.beginPath();
  ctx.moveTo(-22, 4);
  ctx.quadraticCurveTo(0, 10, 22, 4);
  ctx.lineTo(21, 12);
  ctx.quadraticCurveTo(0, 19, -21, 12);
  ctx.closePath();
  ctx.fill();

  // Cabin door seams, inspection fasteners and grab handles.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.strokeStyle = 'rgba(40,45,44,.65)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(7, -11);
    ctx.lineTo(17, -7);
    ctx.quadraticCurveTo(21, 8, 15, 19);
    ctx.lineTo(7, 22);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#333b3c';
    ctx.fillRect(12, 0, 4, 1.65);
    ctx.fillStyle = '#e0dfd3';
    for (let rivet = 0; rivet < 4; rivet++) {
      ctx.fillRect(8, 3 + rivet * 4, 0.9, 0.9);
    }
    ctx.restore();
  }

  const glass = ctx.createLinearGradient(-15, -32, 17, -5);
  glass.addColorStop(0, '#b0f4ef');
  glass.addColorStop(0.43, '#4498ad');
  glass.addColorStop(1, '#244660');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.bezierCurveTo(-12, -34, -18, -23, -19, -9);
  ctx.quadraticCurveTo(0, -16, 19, -9);
  ctx.bezierCurveTo(18, -23, 12, -34, 0, -34);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Seats and glare have separate layers so the cockpit retains depth.
  ctx.fillStyle = 'rgba(14,25,31,.72)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 7, -18, 4.3, 6.6, side * 0.09, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(207,225,226,.34)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-21, -20);
  ctx.quadraticCurveTo(-7, -32, 18, -27);
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = '#485458';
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
    ctx.ellipse(side * 10, 16, 3.25, 5, -side * 0.21, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#afb2a8';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = '#20282c';
    ctx.beginPath();
    ctx.ellipse(side * 10, 16.5, 1.8, 3.2, -side * 0.21, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3a4354';
  }
  // The winged insignia curves across the rescue band on either side.
  for (const side of [-1,1]) {
    ctx.save();
    ctx.scale(side,1);
    ctx.strokeStyle = '#fff2c7';
    ctx.lineWidth = 1.15;
    for (let i=0;i<3;i++) {
      ctx.beginPath();
      ctx.moveTo(12+i*2,10-i*0.7);
      ctx.quadraticCurveTo(14+i*2,9-i*0.7,15+i*2,6.8-i*0.45);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = '#fff4dc';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('05', 0, 28);

  // Transmission housing beneath the exposed rotor hub.
  const cowling = ctx.createLinearGradient(-9, 0, 10, 0);
  cowling.addColorStop(0, '#555d59');
  cowling.addColorStop(0.38, '#c2c4b9');
  cowling.addColorStop(1, '#404946');
  ctx.fillStyle = cowling;
  ctx.beginPath();
  ctx.ellipse(0, -3, 9, 8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#343b3a';
  for (let vent = 0; vent < 3; vent++) {
    ctx.fillRect(-4, vent * 1.6, 8, 0.8);
  }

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
  ctx.translate(0, -8);
  ctx.scale(1, 0.49);
  const blur = clamp(rotorSpeed / 37, 0, 1);
  if (blur > 0.05) {
    ctx.fillStyle = 'rgba(194,236,246,' + blur * 0.065 + ')';
    ctx.strokeStyle = 'rgba(234,251,255,' + blur * 0.16 + ')';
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
    ctx.fillStyle = '#a3aaa3';
    ctx.fillRect(2, -2.1, 13, 4.2);
    ctx.fillStyle = '#555e5c';
    ctx.fillRect(9, -2.6, 4, 5.2);
    ctx.strokeStyle = '#f5ce85';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(54, -4.5);
    ctx.lineTo(55, 2.7);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#363e3e';
  ctx.fillRect(-2.4, -9, 4.8, 8);
  ctx.fillStyle = '#b5bbb1';
  ctx.beginPath();
  ctx.ellipse(0, -8.5, 5.1, 3.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#707b78';
  ctx.beginPath();
  ctx.arc(0, -9.1, 2.1, 0, TAU);
  ctx.fill();
  ctx.restore();
}
