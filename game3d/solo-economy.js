// Each offline session or building preview owns its own wallet and ledger.
export function soloEconomy(startingMoney = 500) {
  let money = startingMoney;
  const ledger = new Set(), inventory = new Map();
  return {
    loadOrCreatePlayer: async ({id,username,spawn}) => ({id,username,...spawn,money}),
    getInventory: async () => [...inventory].map(([itemId,quantity]) => ({itemId,quantity})),
    async applyEconomyTx({idempotencyKey,deltaMoney=0,itemId,deltaQty=0,maxQty=Infinity}) {
      if (ledger.has(idempotencyKey)) return {ok:true,idempotentReplay:true,money};
      if (money+deltaMoney<0) return {ok:false,error:"INSUFFICIENT_FUNDS"};
      const quantity = (inventory.get(itemId) || 0) + deltaQty;
      if (quantity>maxQty) return {ok:false,error:"ALREADY_OWNED"};
      if (quantity<0) return {ok:false,error:"INSUFFICIENT_ITEMS"};
      if (itemId) inventory.set(itemId,quantity);
      if (idempotencyKey) ledger.add(idempotencyKey);
      money += deltaMoney;
      return {ok:true,idempotentReplay:false,money};
    },
  };
}
