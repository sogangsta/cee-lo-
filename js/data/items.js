// Pawnable items. Street value in dollars. Image: assets/items/<id>.png
export const ITEMS = {
  // player's
  watch:     { name: 'Gold Watch',       value: 180, owner: 'player' },
  wallet:    { name: 'Fat Wallet',       value: 60,  owner: 'player' },
  chain:     { name: 'Rope Chain',       value: 350, owner: 'player' },
  carkeys:   { name: "Keys to the '64",  value: 900, owner: 'player' },
  pager:     { name: 'Pager',            value: 45,  owner: 'player' },
  walkman:   { name: 'Walkman',          value: 40,  owner: 'player' },
  sneakers:  { name: 'White High-Tops',  value: 90,  owner: 'player' },
  ring:      { name: 'Nugget Ring',      value: 240, owner: 'player' },
  jacket:    { name: 'Satin Jacket',     value: 75,  owner: 'player' },
  boombox:   { name: 'Boombox',          value: 120, owner: 'player' },
  // rivals ante these
  pinkslip:  { name: 'Pink Slip',        value: 1200, owner: 'rival' },
  scratchoff:{ name: 'Scratch-Off',      value: 25,  owner: 'rival', wild: [0, 500] },
  grill:     { name: 'Gold Grill',       value: 300, owner: 'rival' },
  earrings:  { name: 'Diamond Studs',    value: 400, owner: 'rival' },
  camera:    { name: 'Instant Camera',   value: 70,  owner: 'rival' },
  cigarbox:  { name: 'Cigar Box of Cash',value: 650, owner: 'rival' },
};
export const PLAYER_START_ITEMS = ['watch', 'wallet', 'chain', 'carkeys', 'pager', 'walkman', 'sneakers', 'ring', 'jacket', 'boombox'];
export const RIVAL_ITEMS = ['pinkslip', 'scratchoff', 'grill', 'earrings', 'camera', 'cigarbox'];
export const itemImg = (id) => `assets/items/${id}.png`;
export default ITEMS;
