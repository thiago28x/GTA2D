// Shared walls and parcel dimensions for the model, terrain and driving collision.
export const TACO_TANTRUM = Object.freeze({
  lotW: 19.4,
  lotD: 18.6,
  body: Object.freeze({x:-.48,z:-3.96,w:9.72,d:6.98}),
  entry: Object.freeze({x:-3.45,z:-.66,w:3.27,d:3.30}),
  kitchen: Object.freeze({x:5.39,z:-3.71,w:2.14,d:5.63}),
});

export function tacoTantrumBodyParts(scale=1) {
  const {body,entry,kitchen}=TACO_TANTRUM;
  return [body,entry,kitchen].map(({x,z,w,d})=>({
    x:x*scale,z:z*scale,heading:0,halfW:w*scale/2,halfD:d*scale/2,
  }));
}
