// Loaded into the server while the trailer is filmed: every machine that films a part of a scene has to get the same game.
const crypto = require('node:crypto'), { syncBuiltinESMExports } = require('node:module');
let n = 0;
crypto.randomBytes = (size) => crypto.createHash('shake256', { outputLength: size }).update(`film ${n++}`).digest();
crypto.randomInt = (a, b) => { const [low, high] = b === undefined ? [0, a] : [a, b]; return low + (crypto.randomBytes(4).readUInt32BE(0) % (high - low)); };
syncBuiltinESMExports();
