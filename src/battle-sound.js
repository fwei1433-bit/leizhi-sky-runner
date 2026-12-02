// Pitch sweep, noise colour and tail define each impact. All voices use the effects bus.
const hits = {
  laserCollision: ['激光灼伤','sawtooth',1240,-1040,0.27,'highpass',3200],
  missileCollision: ['追踪弹爆炸','triangle',146,-108,0.51,'lowpass',940],
  dodgeCollision: ['穿甲飞弹命中','square',520,-380,0.18,'bandpass',1730],
  pairCollision: ['双联低空弹命中','triangle',260,-192,0.27,'lowpass',1150],
  ramCollision: ['被突击机撞击','sawtooth',93,-49,0.35,'lowpass',380],
  shockCollision: ['被贴地冲击波掀中','sine',64,85,0.52,'bandpass',490],
  bodyCollision: ['靠近时与机身相撞','triangle',315,-232,0.21,'highpass',1240],
  carrierCollision: ['被运输机甲板炮击中','sawtooth',700,-620,0.43,'bandpass',1380],
  scoutCollision: ['与侦察机正面相撞','square',390,-326,0.32,'highpass',2070],
  irisCollision: ['被折射光闸切中','sine',1620,-1120,0.31,'highpass',3700],
  latticeCollision: ['撞上立体光栅','triangle',830,670,0.23,'bandpass',2410],
  boomerangCollision: ['被回旋弹擦中','sawtooth',385,530,0.28,'bandpass',990],
  minesCollision: ['触发磁吸雷','sine',118,-82,0.53,'lowpass',702],
  pincerCollision: ['机翼夹击','square',183,-88,0.23,'bandpass',540],
  wakeCollision: ['卷入尾涡','triangle',128,235,0.47,'bandpass',1130],
  interceptCollision: ['被截击机群击中','sawtooth',608,-377,0.19,'highpass',1840],
  flakCollision: ['被高低空爆击中','triangle',205,-154,0.42,'highpass',2660]
};

export function impactReason(event) { return hits[event]?.[0]; }

export function playBattleHit(sound, event) {
  const [,wave,pitch,sweep,duration,filter,cutoff] = hits[event];
  sound.tone(pitch,duration,wave,0.12,sweep);
  sound.noise(duration*0.74,0.13,cutoff,filter);
  if (event === 'pairCollision' || event === 'pincerCollision' || event === 'flakCollision')
    sound.noise(duration*0.48,0.095,cutoff*1.65,filter,0.12);
}


// Wind-up and discharge have different timbres so the launch remains audible under the score.
export function playBossDischarge(sound, kind) {
  switch (kind) {
    case 'laser':
      sound.tone(970,0.21,'sawtooth',0.062,-730);
      sound.tone(1680,0.18,'sine',0.047,-1090,0.033);
      break;
    case 'missile':
      sound.noise(0.36,0.14,1700,'bandpass');
      sound.tone(110,0.18,'triangle',0.09,210);
      break;
    case 'ram':
      sound.tone(89,0.51,'sawtooth',0.105,76);
      sound.noise(0.40,0.10,720,'lowpass',0.065);
      break;
    case 'carrier':
      sound.tone(138,0.32,'triangle',0.14,-90);
      sound.noise(0.28,0.11,1350,'bandpass',0.035);
      sound.tone(83,0.38,'sine',0.07,-40,0.13);
      break;
  }
}
