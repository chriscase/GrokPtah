import { memo, useEffect, useRef } from "react";

// Static Studio artwork from storybook/art/canvas/grokptah.js, drawn once per mount.
export const CommandOrbit = memo(function CommandOrbit() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current && typeof CanvasRenderingContext2D !== "undefined") {
      drawGrokPtahOrbit(canvas.current);
    }
  }, []);
  return <canvas ref={canvas} aria-hidden="true" className="command-orbit" />;
});

function drawGrokPtahOrbit(canvas: HTMLCanvasElement) {
  canvas.width = 1240
  canvas.height = 624
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { cos, sin, PI } = Math
  const tau = PI * 2
  ctx.setTransform(2, 0, 0, 2, 636, 312)
  ctx.clearRect(-318, -156, 620, 312)
  let seed = 934
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function spot(x: number, y: number, r: number, color: string) {
    if (!ctx) return
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  spot(35, 0, 178, '#027db154')
  spot(-50, 14, 139, '#475af731')
  for (let i = 0; i < 940; i++) {
    const x = random() * 615 - 316,
      y = random() * 305 - 150
    ctx.globalAlpha = random() * 0.72
    ctx.fillStyle = i % 4 ? '#7dfff7' : '#ab99ff'
    const size = 0.35 + 1.1 * random()
    ctx.fillRect(x, y, size, size)
  }
  ctx.globalAlpha = 1
  for (let i = 0; i < 5; i++) {
    ctx.beginPath()
    ctx.ellipse(0, 0, 158 + i * 34, 47 + i * 7, -0.31 + 0.065 * i, 0, tau)
    ctx.strokeStyle = i % 2 ? '#6bd5ed6e' : '#958cfc78'
    ctx.lineWidth = 0.6
    ctx.setLineDash(i % 2 ? [2, 5] : [])
    ctx.stroke()
    for (const a of [0.45 + i, 3 + i * 0.8]) {
      const x = (158 + i * 34) * cos(a),
        y = (47 + i * 7) * sin(a),
        t = -0.31 + 0.065 * i
      const u = x * cos(t) - y * sin(t),
        v = x * sin(t) + y * cos(t)
      spot(u, v, 10, i % 2 ? '#8b80fe' : '#2adfda')
      ctx.fillStyle = '#defffd'
      ctx.beginPath()
      ctx.arc(u, v, 1.8, 0, tau)
      ctx.fill()
    }
  }
  ctx.setLineDash([])
  const gradient = ctx.createLinearGradient(-122, 63, 123, -68)
  for (const [t, c] of [
    [0, '#9369ff'],
    [0.24, '#6d94ff'],
    [0.55, '#29dbe3'],
    [0.8, '#5bf5ce'],
    [1, '#bbffed'],
  ] as const)
    gradient.addColorStop(t, c)
  ctx.globalCompositeOperation = 'lighter'
  ctx.strokeStyle = gradient
  ctx.fillStyle = gradient
  for (let i = 0; i < 124; i++) {
    ctx.beginPath()
    const a = (tau * i) / 124
    for (let j = 0; j <= 440; j++) {
      const b = (tau * j) / 440
      const phi = a + 2 * b + 0.46 * sin(b * 3 - 0.3)
      const f = 38 + 10 * sin(3 * b + 0.6) + 6 * sin(2 * a + 2 * b)
      const r = 86 + f * cos(phi) + 10 * sin(3 * b)
      const x = r * cos(b)
      const y = 0.76 * r * sin(b) + 0.65 * f * sin(phi) + 15 * sin(3 * b)
      const u = 1.1 * (0.93 * x + 0.37 * y)
      const v = -0.37 * x + 0.93 * y
      if (j === 0) ctx.moveTo(u, v)
      else ctx.lineTo(u, v)
      if (j % 4 === 0) {
        ctx.globalAlpha = 0.29 + 0.38 * random()
        const size = 0.35 + random() * 0.88
        ctx.fillRect(u, v, size, size)
      }
    }
    ctx.globalAlpha = 0.17 + 0.13 * cos(3 * a)
    ctx.lineWidth = 0.65
    ctx.stroke()
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
}
