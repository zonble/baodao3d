const conditions = [
  { name: "晴朗", tint: ["#e6ab6021", "#9a653409", "#a85e2c1a"] },
  { name: "陰天", tint: ["#202f4b57", "#22304030", "#16233430"] },
  { name: "斜雨", tint: ["#15274570", "#142a453b", "#0b1c384d"], rain: true },
  { name: "薄霧", tint: ["#90a7bd12", "#879fb143", "#7b97b064"] },
];

export function chooseWeather(previousName) {
  const choices = conditions.filter(condition => condition.name !== previousName);
  const condition = choices[Math.floor(Math.random() * choices.length)];
  const drops = condition.rain ? Array.from({ length: 54 }, () => ({
    x: Math.random(),
    y: Math.random(),
    speed: 180 + Math.random() * 160,
    length: 8 + Math.random() * 10,
  })) : [];
  return { ...condition, drops };
}

export function drawWeather(ctx, weather, width, height, elapsed, reducedMotion, layer = "background") {
  if (!weather) return;

  ctx.save();
  const tint = ctx.createLinearGradient(0, 0, 0, height);
  tint.addColorStop(0, weather.tint[0]);
  tint.addColorStop(.55, weather.tint[1]);
  tint.addColorStop(1, weather.tint[2]);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, width, height);

  if (!reducedMotion && weather.drops.length) {
    const wrap = (value, span) => ((value % span) + span) % span;
    const foreground = layer === "foreground";
    ctx.strokeStyle = foreground ? "#d5edff6b" : "#c2def354";
    ctx.lineWidth = foreground ? 1.5 : 1;
    ctx.beginPath();
    for (const drop of weather.drops) {
      const distance = elapsed * drop.speed * (foreground ? 1.3 : 1);
      const x = wrap(drop.x * (width + 32) - distance * (foreground ? .34 : .27), width + 32) - 16;
      const y = wrap(drop.y * (height + 40) + distance, height + 40) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - drop.length * (foreground ? .42 : .27), y + drop.length * (foreground ? 1.4 : 1));
    }
    ctx.stroke();
  }
  ctx.restore();
}
