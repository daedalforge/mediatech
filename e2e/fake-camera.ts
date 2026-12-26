const L_CODES = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const R_CODES = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];
const G_CODES = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];
const PARITY_PATTERNS = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

/** Encode les 95 modules d'un EAN-13 valide, pour une caméra factice de test. */
function ean13Modules(isbn: string): string {
  if (!/^\d{13}$/.test(isbn)) throw new Error("Un EAN-13 de 13 chiffres est attendu.");
  const pattern = PARITY_PATTERNS[Number(isbn.charAt(0))];
  if (!pattern) throw new Error("Premier chiffre EAN-13 invalide.");
  let modules = "101";
  for (let index = 1; index <= 6; index += 1) {
    const digit = Number(isbn.charAt(index));
    modules += pattern.charAt(index - 1) === "L"
      ? (L_CODES[digit] ?? "")
      : (G_CODES[digit] ?? "");
  }
  modules += "01010";
  for (let index = 7; index <= 12; index += 1) {
    modules += R_CODES[Number(isbn.charAt(index))] ?? "";
  }
  return `${modules}101`;
}

/**
 * Script injecté avant le chargement de la page : il remplace la caméra par un
 * canvas contenant le code-barres, sans dépendre d'un périphérique réel.
 */
export function fakeIsbnCameraScript(isbn: string): string {
  const modules = ean13Modules(isbn);
  return `(() => {
    const modules = ${JSON.stringify(modules)};
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 480;
    const context = canvas.getContext("2d");
    const draw = () => {
      if (!context) return;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = "#111";
      const width = 5;
      const x0 = 82;
      const y0 = 90;
      const height = 260;
      for (let index = 0; index < modules.length; index += 1) {
        if (modules.charAt(index) === "1") {
          context.fillRect(x0 + index * width, y0, width, height);
        }
      }
    };
    draw();
    setInterval(draw, 100);
    const stream = canvas.captureStream(15);
    const getUserMedia = async () => stream;
    if (navigator.mediaDevices) {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        configurable: true,
        value: getUserMedia,
      });
    } else {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: { getUserMedia },
      });
    }
  })();`;
}
