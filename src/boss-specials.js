const ALL = [0, 1, 2, 3, 4];
export const SPECIALS = {
  boomerang: { name: '回旋飞弹', color: '#ff9467', beats: 2, lead: 0.91, shape: 'arc', hint: '避开去程，再避开折返线' },
  mines: { name: '磁吸雷阵', color: '#f6bd5e', beats: 2, lead: 1.08, shape: 'mine', hint: '雷区会扩大，变道或飞跃' },
  intercept: { name: '交叉截击', color: '#6bf5de', beats: 3, lead: 0.93, shape: 'cross', hint: '沿交叉机群之间的缺口变道' },
  flak: { name: '高低空爆', color: '#ceb2ff', beats: 2, lead: 1.06, shape: 'burst', hint: '高空爆破时压低，低空爆破时飞跃' }
};

const orders = { missile: ['boomerang', 'mines'], carrier: ['intercept', 'flak'] };
export function makeSpecial(kind, sequence, lane) {
  const key = orders[kind][sequence % 2];
  return { key, origin: lane, direction: lane <= 2 ? 1 : -1, beat: 0 };
}

export function setSpecialBeat(special, lane) {
  const { key, origin, beat, direction } = special;
  special.height = 'any';
  switch (key) {
    case 'boomerang': special.lanes = beat ? ALL.filter(i => i !== origin && Math.abs(i - origin) <= 2) : [origin]; break;
    case 'mines': special.lanes = ALL.filter(i => i === origin || (beat && Math.abs(i - lane) <= 1)); special.height = 'low'; break;
    case 'intercept': special.lanes = beat === 1 ? [1, 3] : beat === 2 ? [0, 2, 4] : direction === 1 ? [0, 2] : [2, 4]; break;
    case 'flak': special.height = beat ? 'low' : 'high'; special.lanes = ALL; break;
  }
}

export const LOW_SPECIAL_CLEARANCE = 0.96;
export const HIGH_SPECIAL_CLEARANCE = 0.68;

export function specialConnects(special, lane, altitude) {
  return special.lanes.includes(lane) && (special.height === 'any' ||
    (special.height === 'low' ? altitude < LOW_SPECIAL_CLEARANCE : altitude > HIGH_SPECIAL_CLEARANCE));
}
