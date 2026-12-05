// addons/lib/osc.js - leitor OSC mínimo (UDP) para receber dados do Mixxx
// Suporta mensagens e bundles, tipos i, f, s, b, h, t, d, T, F, N, I.

function pad4(length) {
  return (4 - (length % 4)) % 4;
}

function readOscString(buffer, offset) {
  const end = buffer.indexOf(0, offset);
  if (end === -1) return [buffer.toString("utf8", offset), buffer.length];
  const value = buffer.toString("utf8", offset, end);
  let next = end + 1;
  next += pad4(next);
  return [value, next];
}

function parseMessage(buffer, start, end, output) {
  let offset = start;
  const [address, afterAddress] = readOscString(buffer, offset);
  offset = afterAddress;
  if (!address || address[0] !== "/") return;

  if (offset >= end) {
    output.push({ address, args: [] });
    return;
  }

  const [tags, afterTags] = readOscString(buffer, offset);
  offset = afterTags;
  const args = [];

  for (let i = 1; i < tags.length; i++) {
    const type = tags[i];
    if (type === "i") {
      args.push(buffer.readInt32BE(offset));
      offset += 4;
    } else if (type === "f") {
      args.push(buffer.readFloatBE(offset));
      offset += 4;
    } else if (type === "s") {
      const [value, next] = readOscString(buffer, offset);
      args.push(value);
      offset = next;
    } else if (type === "b") {
      const size = buffer.readInt32BE(offset);
      offset += 4;
      args.push(buffer.subarray(offset, offset + size));
      offset += size + pad4(size);
    } else if (type === "h" || type === "t") {
      args.push(buffer.readBigInt64BE(offset));
      offset += 8;
    } else if (type === "d") {
      args.push(buffer.readDoubleBE(offset));
      offset += 8;
    } else if (type === "T") {
      args.push(true);
    } else if (type === "F") {
      args.push(false);
    } else if (type === "N") {
      args.push(null);
    } else if (type === "I") {
      args.push(Infinity);
    } else {
      break;
    }
  }

  output.push({ address, args });
}

function parseOSC(buffer) {
  const messages = [];

  function parsePacket(buf, start, end) {
    if (end - start >= 8 && buf.toString("ascii", start, start + 8) === "#bundle\0") {
      let offset = start + 16;
      while (offset + 4 <= end) {
        const size = buf.readInt32BE(offset);
        offset += 4;
        if (size <= 0 || offset + size > end) break;
        parsePacket(buf, offset, offset + size);
        offset += size;
      }
      return;
    }
    parseMessage(buf, start, end, messages);
  }

  parsePacket(buffer, 0, buffer.length);
  return messages;
}

module.exports = { parseOSC };
