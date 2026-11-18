"use strict";
// A generated, non-identifying PNG for attachment tests. Never use a real ID.
const zlib = require("node:zlib");
function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); } return (crc ^ 0xffffffff) >>> 0; }
function chunk(name, value) { const type = Buffer.from(name), size = Buffer.alloc(4), crc = Buffer.alloc(4); size.writeUInt32BE(value.length); crc.writeUInt32BE(crc32(Buffer.concat([type, value]))); return Buffer.concat([size, type, value, crc]); }
const header = Buffer.alloc(13); header.writeUInt32BE(160, 0); header.writeUInt32BE(100, 4); header[8] = 8; header[9] = 2;
const rows = Buffer.alloc((160 * 3 + 1) * 100, 220); for (let row = 0; row < 100; row++) rows[row * (160 * 3 + 1)] = 0;
module.exports = "data:image/png;base64," + Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]).toString("base64");
