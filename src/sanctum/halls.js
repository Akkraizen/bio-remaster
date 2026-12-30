const gothic = (x) => 2.25 + 1.85 * Math.pow(Math.max(0, 1 - Math.abs(x)), 0.62);
const lidded = (x) => { const t = Math.max(0, Math.min(1, (x + 0.62) / 1.3)); return 4 - 1.45 * t * t * (3 - 2 * t) };

export const HALLS = [
  { id: "gym", name: "Тренажёрный", path: "/squat/5x5", half: 1.3, tall: 3.05, top: () => 3.05, glow: 0xff4a2a, deep: "#ff2a12", pale: "#ff9a7c",
    phrases: ["Ещё одно повторение.", "Железо не врёт.", "Отдых – тоже подход."] },
  { id: "chess", name: "Шахматный", path: "/e4/e5/Nf3", half: 1.08, tall: 4.1, top: gothic, glow: 0xffb42e, deep: "#d98a10", pale: "#ffe0a0",
    phrases: ["Ход за тобой.", "Нашёл хороший ход? Ищи лучше.", "Пешка тоже мечтает."] },
  { id: "core", name: "Инженерный", path: "/core", half: 1, tall: 3.9, cut: 0.46, glow: 0x35ff7a, deep: "#1f9a55", pale: "#8dffba",
    phrases: ["Работает – не трогай.", "На моей машине всё запускалось.", "Сначала сломай, потом пойми."] },
  { id: "artists", name: "Художники", path: "/after/…", half: 1.05, tall: 3.8, top: (x) => 2.95 + 0.85 * Math.sqrt(Math.max(0, 1 - x * x)), glow: 0x4a78ff, deep: "#1c3cff", pale: "#9db8ff",
    phrases: ["Сначала был пустой лист.", "Смотри дольше, чем хочется.", "Каждый мазок был решением."] },
  { id: "music", name: "Музыкальный", path: "/side-a/01", half: 1.1, tall: 4, top: lidded, glow: 0xa84aff, deep: "#7a1cff", pale: "#d9a8ff",
    phrases: ["Сделай погромче.", "Ещё один трек – и спать.", "Тишина – тоже нота."] }
];

export function outline(hall, gx = 0, gy = gx, base = 0) {
  const w = hall.half + gx, points = [[-w, base], [w, base]];
  if (hall.cut) {
    const h = hall.tall + gy, c = hall.cut + gx * 0.5;
    points.push([w, h - c], [w - c, h], [-w + c, h], [-w, h - c]);
  } else if (hall.id === "gym") points.push([w, hall.tall + gy], [-w, hall.tall + gy]);
  else for (let i = 0; i <= 48; i++) { const x = Math.cos((i / 48) * Math.PI); points.push([x * w, hall.top(x) + gy]) }
  return points;
}
