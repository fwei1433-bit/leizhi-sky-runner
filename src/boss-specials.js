const ALL = [0, 1, 2, 3, 4];
export const SPECIALS = {
  iris: { name: '折射光闸', color: '#ff80c6', beats: 3, lead: 0.92, shape: 'gate', hint: '跟随亮起的缺口变道' },
  lattice: { name: '双层光栅', color: '#ffbbda', beats: 2, lead: 1.12, shape: 'ring', hint: '先跳过低束，再降到高束下方' },
  boomerang: { name: '回旋飞弹', color: '#ff9467', beats: 2, lead: 0.91, shape: 'arc', hint: '避开去程，再避开折返线' },
  mines: { name: '磁吸雷阵', color: '#f6bd5e', beats: 2, lead: 1.08, shape: 'mine', hint: '雷区会扩大，变道或飞跃' },
  pincer: { name: '钳翼合围', color: '#ff8d6c', beats: 2, lead: 1.07, shape: 'wings', hint: '先入中央缺口，再从两侧突围' },
  wake: { name: '涡流追击', color: '#ffc974', beats: 2, lead: 0.98, shape: 'vortex', hint: '先避开锁定航道，再跳过扩散尾流' },
  intercept: { name: '交叉截击', color: '#6bf5de', beats: 3, lead: 0.93, shape: 'cross', hint: '沿交叉机群之间的缺口变道' },
  flak: { name: '高低空爆', color: '#ceb2ff', beats: 2, lead: 1.06, shape: 'burst', hint: '高空爆破时压低，低空爆破时飞跃' }
};

const orders = { laser: ['iris', 'lattice'], missile: ['boomerang', 'mines'], ram: ['pincer', 'wake'], carrier: ['intercept', 'flak'] };
export function makeSpecial(kind, sequence, lane) {
  const key = orders[kind][sequence % 2];
  return { key, origin: lane, direction: lane <= 2 ? 1 : -1, beat: 0 };
}

export function setSpecialBeat(special, lane) {
  const { key, origin, beat, direction } = special;
  special.height = 'any';
  switch (key) {
    case 'iris': special.lanes = ALL.filter(i => i !== 2 + direction * (beat - 1)); break;
    case 'lattice': special.height = beat ? 'high' : 'low'; special.lanes = ALL; break;
    case 'boomerang': special.lanes = beat ? ALL.filter(i => i !== origin && Math.abs(i - origin) <= 2) : [origin]; break;
    case 'mines': special.lanes = ALL.filter(i => i === origin || (beat && Math.abs(i - lane) <= 1)); special.height = 'low'; break;
    case 'pincer': special.lanes = beat ? [1, 2, 3] : [0, 1, 3, 4]; break;
    case 'wake': special.lanes = beat ? ALL : [origin]; special.height = beat ? 'low' : 'any'; break;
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
