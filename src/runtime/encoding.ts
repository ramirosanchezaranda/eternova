/** Las letras de Windows-1252 que en Unicode tienen otro número: las de 0x80 a 0x9F. Donde hay un espacio no hay ninguna. */
const ANSI = "€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ";

/**
 * Lo que dice un archivo de texto, sin la marca del principio. Nada, si no es un texto.
 * Casi todos están en UTF-8. Excel y otros programas de Windows también los guardan en "ANSI", o en UTF-16, que se reconoce por la marca.
 */
export function textOf(bytes: Uint8Array): string | undefined {
  const decode = (encoding: string) => {
    try {
      return new TextDecoder(encoding, { fatal: true }).decode(bytes);
    } catch {
      return undefined;
    }
  };
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) return decode("utf-16le");
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) return decode("utf-16be");
  const text = decode("utf-8");
  if (text !== undefined) return text;
  let ansi = "";
  for (const byte of bytes) {
    const letter = byte >= 0x80 && byte <= 0x9F ? ANSI[byte - 0x80] : String.fromCharCode(byte);
    if ((letter === " " && byte !== 32) || (byte < 32 && ![9, 10, 12, 13].includes(byte))) return undefined;
    ansi += letter;
  }
  return ansi;
}
