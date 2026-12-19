// +Z faces the street. Keep the street apron free of colliders; the court
// deck is walkable, but the raised pool basin is a solid obstacle.
const angle = Math.PI * 0.157;
export const VACANCY_ISSUES = Object.freeze({
  lotW: 26, lotD: 25.6,
  lobby: Object.freeze({x:0,z:-7.27,w:6.4,d:4.08,heading:0}),
  wings: Object.freeze([-1,1].map(s=>Object.freeze({x:s*6.2,z:-1.13,w:3.7,d:12.15,heading:s*angle}))),
  pool: Object.freeze({x:0,z:2.55}),
  poolSolids: Object.freeze([
    Object.freeze({x:-1.98,z:2.48,w:2.24,d:3.01,heading:-.17}),
    Object.freeze({x:-.18,z:2.68,w:2.39,d:2.87,heading:.05}),
    Object.freeze({x:1.70,z:2.85,w:2.03,d:3.28,heading:.22}),
  ]),
  pylon: Object.freeze({x:-10.86,z:5.83,w:.44,d:.46,heading:0}),
});
export function vacancyIssuesBodyParts(factor=1) {
  const {lobby,wings,poolSolids,pylon}=VACANCY_ISSUES;
  return [lobby,...wings,...poolSolids,pylon].map(({x,z,w,d,heading})=>({
    x:x*factor, z:z*factor, halfW:w*factor/2, halfD:d*factor/2, heading,
  }));
}
