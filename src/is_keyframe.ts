function isKeyFrame(buf: Uint8Array): boolean {
  // Look for IDR (type 5) or SPS/PPS (7/8) NALs to mark ‘key’
  for (let i = 0; i + 4 < buf.length; i++) {
    if (buf[i] === 0 && buf[i + 1] === 0 && (buf[i + 2] === 1 || (buf[i + 2] === 0 && buf[i + 3] === 1))) {
      const nalType = buf[i + 3 + (buf[i + 2] === 0 ? 1 : 0)]! & 0x1f;
      if (nalType === 5 || nalType === 7 || nalType === 8) return true;
    }
  }
  return false;
}
